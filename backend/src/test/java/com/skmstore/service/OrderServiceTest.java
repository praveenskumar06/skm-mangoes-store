package com.skmstore.service;

import com.skmstore.dto.request.PlaceOrderRequest;
import com.skmstore.dto.response.OrderResponse;
import com.skmstore.exception.BusinessException;
import com.skmstore.model.Address;
import com.skmstore.model.Order;
import com.skmstore.model.OrderStatus;
import com.skmstore.model.PaymentStatus;
import com.skmstore.model.Product;
import com.skmstore.model.User;
import com.skmstore.repository.AddressRepository;
import com.skmstore.repository.OrderRepository;
import com.skmstore.repository.ProductRepository;
import com.skmstore.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private AddressRepository addressRepository;

    @Mock
    private SettingsService settingsService;

    private OrderService orderService;

    @BeforeEach
    void setUp() {
        orderService = new OrderService(orderRepository, userRepository, productRepository, addressRepository, settingsService);
    }

    @Test
    void getOrderForUser_shouldRejectOrderBelongingToAnotherUser() {
        Order order = new Order();
        User owner = new User();
        owner.setId(10L);
        order.setUser(owner);

        when(orderRepository.findByIdWithDetails(99L)).thenReturn(Optional.of(order));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> orderService.getOrderForUser(20L, "ROLE_USER", 99L));

        assertEquals("Order does not belong to the user", exception.getMessage());
    }

    @Test
    void getOrderForUser_shouldHideTrackingForUserWhenDisabled() {
        Order order = createSampleOrder(10L);
        order.setCourierName("DTDC");
        order.setTrackingId("TRACK123");

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(settingsService.isTrackingVisibleToCustomer()).thenReturn(false);

        OrderResponse response = orderService.getOrderForUser(10L, "ROLE_USER", 1L);

        assertNull(response.getCourierName());
        assertNull(response.getTrackingId());
    }

    @Test
    void getOrderForUser_shouldShowTrackingForAdminEvenWhenHiddenFromCustomer() {
        Order order = createSampleOrder(10L);
        order.setCourierName("DTDC");
        order.setTrackingId("TRACK123");

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));

        OrderResponse response = orderService.getOrderForUser(99L, "ROLE_ADMIN", 1L);

        assertEquals("DTDC", response.getCourierName());
        assertEquals("TRACK123", response.getTrackingId());
    }

    @Test
    void getUserOrders_shouldHideTrackingWhenDisabled() {
        Order order = createSampleOrder(10L);
        order.setCourierName("BlueDart");
        order.setTrackingId("BD999");

        when(settingsService.isTrackingVisibleToCustomer()).thenReturn(false);
        when(orderRepository.findByUserIdOrderByOrderDateDesc(10L)).thenReturn(List.of(order));

        List<OrderResponse> responses = orderService.getUserOrders(10L);

        assertEquals(1, responses.size());
        assertNull(responses.get(0).getCourierName());
        assertNull(responses.get(0).getTrackingId());
    }

    @Test
    void placeOrder_shouldThrowWhenSeasonClosed() {
        when(settingsService.isSeasonActive()).thenReturn(false);

        PlaceOrderRequest request = createOrderRequest(1L, 100L, new BigDecimal("3.00"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> orderService.placeOrder(10L, request));
        assertTrue(ex.getMessage().contains("mango season has not started"));
    }

    @Test
    void placeOrder_shouldThrowWhenOutsideDeliveryZone() {
        User user = createUser(10L);
        Address address = createAddress(1L, user, "Maharashtra");

        when(settingsService.isSeasonActive()).thenReturn(true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(addressRepository.findById(1L)).thenReturn(Optional.of(address));
        doThrow(new BusinessException("Delivery is available only in: Tamil Nadu,Pondicherry,Karnataka"))
                .when(settingsService).validateDeliveryZone("Maharashtra");

        PlaceOrderRequest request = createOrderRequest(1L, 100L, new BigDecimal("3.00"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> orderService.placeOrder(10L, request));
        assertTrue(ex.getMessage().contains("Delivery is available only in"));
    }

    @Test
    void placeOrder_shouldThrowWhenBelowMinOrderKg() {
        User user = createUser(10L);
        Address address = createAddress(1L, user, "Tamil Nadu");
        Product product = createProduct(100L, new BigDecimal("350.00"), new BigDecimal("50.00"), new BigDecimal("3.00"));

        when(settingsService.isSeasonActive()).thenReturn(true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(addressRepository.findById(1L)).thenReturn(Optional.of(address));
        when(productRepository.findById(100L)).thenReturn(Optional.of(product));

        PlaceOrderRequest request = createOrderRequest(1L, 100L, new BigDecimal("2.00"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> orderService.placeOrder(10L, request));
        assertTrue(ex.getMessage().contains("Minimum order"));
    }

    @Test
    void placeOrder_shouldThrowWhenInsufficientStock() {
        User user = createUser(10L);
        Address address = createAddress(1L, user, "Tamil Nadu");
        Product product = createProduct(100L, new BigDecimal("350.00"), new BigDecimal("4.00"), new BigDecimal("3.00"));

        when(settingsService.isSeasonActive()).thenReturn(true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(addressRepository.findById(1L)).thenReturn(Optional.of(address));
        when(productRepository.findById(100L)).thenReturn(Optional.of(product));

        PlaceOrderRequest request = createOrderRequest(1L, 100L, new BigDecimal("5.00"));

        BusinessException ex = assertThrows(BusinessException.class,
                () -> orderService.placeOrder(10L, request));
        assertTrue(ex.getMessage().contains("Insufficient stock"));
    }

    @Test
    void placeOrder_shouldDeductStockAndComputeDeliveryFeeInMockMode() {
        User user = createUser(10L);
        Address address = createAddress(1L, user, "Tamil Nadu");
        Product product = createProduct(100L, new BigDecimal("300.00"), new BigDecimal("20.00"), new BigDecimal("3.00"));

        when(settingsService.isSeasonActive()).thenReturn(true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(addressRepository.findById(1L)).thenReturn(Optional.of(address));
        when(productRepository.findById(100L)).thenReturn(Optional.of(product));
        when(settingsService.calculateDeliveryFee(argThat(bd -> bd != null && bd.compareTo(new BigDecimal("1200.00")) == 0)))
                .thenReturn(new BigDecimal("80.00"));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order saved = inv.getArgument(0);
            saved.setId(55L);
            return saved;
        });

        PlaceOrderRequest request = createOrderRequest(1L, 100L, new BigDecimal("4.00"));

        OrderResponse response = orderService.placeOrder(10L, request);

        assertEquals(new BigDecimal("16.00"), product.getStockKg());
        assertEquals(new BigDecimal("80.00"), response.getDeliveryFee());
        assertEquals(new BigDecimal("1280.00"), response.getTotalAmount());
        assertEquals("CONFIRMED", response.getStatus());
        verify(productRepository).save(product);
    }

    @Test
    void placeOrder_shouldVerifyHmacSignatureWhenRazorpayConfigured() throws Exception {
        String keyId = "rzp_test_123";
        String keySecret = "super_secret_key";
        OrderService rzpOrderService = new OrderService(
                orderRepository, userRepository, productRepository, addressRepository, settingsService,
                keyId, keySecret);

        User user = createUser(10L);
        Address address = createAddress(1L, user, "Karnataka");
        Product product = createProduct(100L, new BigDecimal("250.00"), new BigDecimal("10.00"), new BigDecimal("3.00"));

        when(settingsService.isSeasonActive()).thenReturn(true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(addressRepository.findById(1L)).thenReturn(Optional.of(address));
        when(productRepository.findById(100L)).thenReturn(Optional.of(product));
        when(settingsService.calculateDeliveryFee(argThat(bd -> bd != null && bd.compareTo(new BigDecimal("750.00")) == 0)))
                .thenReturn(BigDecimal.ZERO);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        PlaceOrderRequest invalidReq = createOrderRequest(1L, 100L, new BigDecimal("3.00"));
        invalidReq.setRazorpaySignature("invalid_sig");

        assertThrows(BusinessException.class, () -> rzpOrderService.placeOrder(10L, invalidReq));

        // Now test valid HMAC-SHA256 signature
        String validSig = hmacSha256("order_rzp_1|pay_rzp_1", keySecret);
        PlaceOrderRequest validReq = createOrderRequest(1L, 100L, new BigDecimal("3.00"));
        validReq.setRazorpayOrderId("order_rzp_1");
        validReq.setRazorpayPaymentId("pay_rzp_1");
        validReq.setRazorpaySignature(validSig);

        OrderResponse response = rzpOrderService.placeOrder(10L, validReq);
        assertEquals(new BigDecimal("750.00"), response.getTotalAmount());
        assertEquals("pay_rzp_1", response.getPaymentId());
    }

    @Test
    void previewOrderPricing_shouldCalculateSubtotalDeliveryFeeAndTotal() {
        User user = createUser(10L);
        Address address = createAddress(1L, user, "Pondicherry");
        Product product = createProduct(100L, new BigDecimal("200.00"), new BigDecimal("15.00"), new BigDecimal("3.00"));

        when(settingsService.isSeasonActive()).thenReturn(true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(addressRepository.findById(1L)).thenReturn(Optional.of(address));
        when(productRepository.findById(100L)).thenReturn(Optional.of(product));
        when(settingsService.calculateDeliveryFee(argThat(bd -> bd != null && bd.compareTo(new BigDecimal("600.00")) == 0)))
                .thenReturn(new BigDecimal("50.00"));

        PlaceOrderRequest.OrderItemRequest item = new PlaceOrderRequest.OrderItemRequest();
        item.setProductId(100L);
        item.setQuantityKg(new BigDecimal("3.00"));

        OrderService.OrderPricing pricing = orderService.previewOrderPricing(10L, 1L, List.of(item));

        assertEquals(new BigDecimal("600.00"), pricing.subtotal());
        assertEquals(new BigDecimal("50.00"), pricing.deliveryFee());
        assertEquals(new BigDecimal("650.00"), pricing.totalAmount());
        verify(productRepository, never()).save(any());
    }

    private String hmacSha256(String data, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : hash) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private User createUser(Long id) {
        User user = new User();
        user.setId(id);
        user.setName("Test User");
        user.setPhone("9876543210");
        user.setEmail("test@example.com");
        return user;
    }

    private Address createAddress(Long id, User user, String state) {
        Address address = new Address();
        address.setId(id);
        address.setUser(user);
        address.setFullName("Test User");
        address.setPhone("9876543210");
        address.setAddressLine("123 Mango St");
        address.setCity("Chennai");
        address.setState(state);
        address.setPincode("600001");
        return address;
    }

    private Product createProduct(Long id, BigDecimal price, BigDecimal stockKg, BigDecimal minOrderKg) {
        Product product = new Product();
        product.setId(id);
        product.setName("Imam Pasand");
        product.setOriginalPrice(price);
        product.setStockKg(stockKg);
        product.setMinOrderKg(minOrderKg);
        product.setActive(true);
        return product;
    }

    private PlaceOrderRequest createOrderRequest(Long addressId, Long productId, BigDecimal qty) {
        PlaceOrderRequest req = new PlaceOrderRequest();
        req.setAddressId(addressId);
        req.setRazorpayOrderId("order_mock_1");
        req.setRazorpayPaymentId("pay_mock_1");
        PlaceOrderRequest.OrderItemRequest item = new PlaceOrderRequest.OrderItemRequest();
        item.setProductId(productId);
        item.setQuantityKg(qty);
        req.setItems(List.of(item));
        return req;
    }

    private Order createSampleOrder(Long userId) {
        User user = createUser(userId);
        Address address = createAddress(1L, user, "Tamil Nadu");
        Order order = new Order();
        order.setId(1L);
        order.setUser(user);
        order.setAddress(address);
        order.setDeliveryFee(BigDecimal.ZERO);
        order.setTotalAmount(new BigDecimal("1000.00"));
        order.setStatus(OrderStatus.SHIPPED);
        order.setPaymentStatus(PaymentStatus.PAID);
        return order;
    }
}
