package com.skmstore.service;

import com.skmstore.dto.request.PlaceOrderRequest;
import com.skmstore.dto.response.OrderResponse;
import com.skmstore.exception.BusinessException;
import com.skmstore.exception.ResourceNotFoundException;
import com.skmstore.model.*;
import com.skmstore.repository.AddressRepository;
import com.skmstore.repository.OrderRepository;
import com.skmstore.repository.ProductRepository;
import com.skmstore.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class OrderService {

    public record OrderPricing(BigDecimal subtotal, BigDecimal deliveryFee, BigDecimal totalAmount) {}

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final AddressRepository addressRepository;
    private final SettingsService settingsService;
    private final String razorpayKeyId;
    private final String razorpayKeySecret;
    private ProductService productService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setProductService(ProductService productService) {
        this.productService = productService;
    }

    public OrderService(OrderRepository orderRepository,
                        UserRepository userRepository,
                        ProductRepository productRepository,
                        AddressRepository addressRepository,
                        SettingsService settingsService) {
        this(orderRepository, userRepository, productRepository, addressRepository, settingsService, "", "");
    }

    @Autowired
    public OrderService(OrderRepository orderRepository,
                        UserRepository userRepository,
                        ProductRepository productRepository,
                        AddressRepository addressRepository,
                        SettingsService settingsService,
                        @Value("${app.razorpay.key-id:}") String razorpayKeyId,
                        @Value("${app.razorpay.key-secret:}") String razorpayKeySecret) {
        this.orderRepository = orderRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.addressRepository = addressRepository;
        this.settingsService = settingsService;
        this.razorpayKeyId = razorpayKeyId != null ? razorpayKeyId : "";
        this.razorpayKeySecret = razorpayKeySecret != null ? razorpayKeySecret : "";
    }

    @Transactional(readOnly = true)
    public OrderPricing previewOrderPricing(Long userId, Long addressId, List<PlaceOrderRequest.OrderItemRequest> items) {
        validateSeasonAndAddress(userId, addressId);
        if (items == null || items.isEmpty()) {
            throw new BusinessException("Order must contain at least one item");
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        for (PlaceOrderRequest.OrderItemRequest itemReq : items) {
            Product product = validateAndGetProduct(itemReq);
            subtotal = subtotal.add(product.getEffectivePrice().multiply(itemReq.getQuantityKg()));
        }

        subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
        BigDecimal deliveryFee = settingsService.calculateDeliveryFee(subtotal).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalAmount = subtotal.add(deliveryFee).setScale(2, RoundingMode.HALF_UP);
        return new OrderPricing(subtotal, deliveryFee, totalAmount);
    }

    @Transactional
    public OrderResponse placeOrder(Long userId, PlaceOrderRequest request) {
        Address address = validateSeasonAndAddress(userId, request.getAddressId());
        User user = address.getUser();

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new BusinessException("Order must contain at least one item");
        }

        verifyPayment(request);

        Order order = new Order();
        order.setUser(user);
        order.setAddress(address);

        BigDecimal subtotal = BigDecimal.ZERO;

        for (PlaceOrderRequest.OrderItemRequest itemReq : request.getItems()) {
            Product product = validateAndGetProduct(itemReq);

            OrderItem orderItem = new OrderItem();
            orderItem.setProduct(product);
            orderItem.setProductName(product.getName());
            orderItem.setQuantityKg(itemReq.getQuantityKg());
            orderItem.setPricePerKg(product.getEffectivePrice());

            order.addItem(orderItem);
            subtotal = subtotal.add(orderItem.getLineTotal());

            // Deduct stock
            product.setStockKg(product.getStockKg().subtract(itemReq.getQuantityKg()));
            productRepository.save(product);
        }

        subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
        BigDecimal deliveryFee = settingsService.calculateDeliveryFee(subtotal).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalAmount = subtotal.add(deliveryFee).setScale(2, RoundingMode.HALF_UP);

        order.setDeliveryFee(deliveryFee);
        order.setTotalAmount(totalAmount);

        // All orders are confirmed (payment mandatory)
        order.setStatus(OrderStatus.CONFIRMED);
        order.setPaymentStatus(PaymentStatus.PAID);
        order.setPaymentId(request.getRazorpayPaymentId());
        order.setRazorpayOrderId(request.getRazorpayOrderId());

        order = orderRepository.save(order);
        if (productService != null) {
            productService.evictActiveProductsCache();
        }
        return toResponse(order);
    }

    private Address validateSeasonAndAddress(Long userId, Long addressId) {
        if (!settingsService.isSeasonActive()) {
            throw new BusinessException("Ordering is disabled — mango season has not started yet");
        }

        userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Address address = addressRepository.findById(addressId)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found"));

        if (!address.getUser().getId().equals(userId)) {
            throw new BusinessException("Address does not belong to the user");
        }

        settingsService.validateDeliveryZone(address.getState());
        return address;
    }

    private Product validateAndGetProduct(PlaceOrderRequest.OrderItemRequest itemReq) {
        Product product = productRepository.findById(itemReq.getProductId())
                .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + itemReq.getProductId()));

        if (!Boolean.TRUE.equals(product.getActive())) {
            throw new BusinessException("Product is not available: " + product.getName());
        }

        if (itemReq.getQuantityKg().compareTo(product.getMinOrderKg()) < 0) {
            throw new BusinessException("Minimum order for " + product.getName()
                    + " is " + product.getMinOrderKg() + " KG");
        }

        if (product.getStockKg().compareTo(itemReq.getQuantityKg()) < 0) {
            throw new BusinessException("Insufficient stock for " + product.getName()
                    + ". Available: " + product.getStockKg() + " KG");
        }

        return product;
    }

    private void verifyPayment(PlaceOrderRequest request) {
        boolean razorpayConfigured = !razorpayKeyId.isBlank() && !razorpayKeySecret.isBlank();
        String rzpOrderId = request.getRazorpayOrderId();
        String rzpPaymentId = request.getRazorpayPaymentId();
        String rzpSignature = request.getRazorpaySignature();

        if (rzpOrderId == null || rzpOrderId.isBlank() || rzpPaymentId == null || rzpPaymentId.isBlank()) {
            throw new BusinessException("Payment order ID and payment ID are required");
        }

        if (razorpayConfigured) {
            if (rzpSignature == null || rzpSignature.isBlank()) {
                throw new BusinessException("Payment signature is required");
            }
            if (!verifyRazorpaySignature(rzpOrderId, rzpPaymentId, rzpSignature, razorpayKeySecret)) {
                throw new BusinessException("Invalid payment signature");
            }
        }
    }

    private boolean verifyRazorpaySignature(String orderId, String paymentId, String signature, String secret) {
        try {
            String payload = orderId + "|" + paymentId;
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKeySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKeySpec);
            byte[] hash = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return MessageDigest.isEqual(
                    hex.toString().getBytes(StandardCharsets.UTF_8),
                    signature.trim().getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return false;
        }
    }

    public List<OrderResponse> getUserOrders(Long userId) {
        boolean showTracking = settingsService.isTrackingVisibleToCustomer();
        return orderRepository.findByUserIdOrderByOrderDateDesc(userId).stream()
                .map(order -> toResponse(order, showTracking))
                .collect(Collectors.toList());
    }

    public List<OrderResponse> getTodaysOrders() {
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        LocalDateTime endOfDay = LocalDate.now().atTime(LocalTime.MAX);
        return orderRepository.findTodaysOrders(startOfDay, endOfDay).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<OrderResponse> getOrdersByDate(String dateStr) {
        LocalDate date = LocalDate.parse(dateStr);
        LocalDateTime startOfDay = date.atStartOfDay();
        LocalDateTime endOfDay = date.atTime(LocalTime.MAX);
        return orderRepository.findTodaysOrders(startOfDay, endOfDay).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<OrderResponse> getTodaysOrdersByStatus(OrderStatus status) {
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        LocalDateTime endOfDay = LocalDate.now().atTime(LocalTime.MAX);
        return orderRepository.findTodaysOrdersByStatus(startOfDay, endOfDay, status).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<OrderResponse> getAllOrders() {
        return orderRepository.findAllByOrderByOrderDateDesc().stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<OrderResponse> getOrdersByStatus(OrderStatus status) {
        return orderRepository.findByStatusOrderByOrderDateDesc(status).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public OrderResponse updateOrderStatus(Long orderId, OrderStatus status) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        order.setStatus(status);
        order = orderRepository.save(order);
        if (productService != null) {
            productService.evictActiveProductsCache();
        }
        return toResponse(order);
    }

    @Transactional
    public OrderResponse updateCourierInfo(Long orderId, String courierName, String trackingId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        order.setCourierName(courierName);
        order.setTrackingId(trackingId);
        if (order.getStatus() == OrderStatus.CONFIRMED) {
            order.setStatus(OrderStatus.SHIPPED);
        }
        order = orderRepository.save(order);
        if (productService != null) {
            productService.evictActiveProductsCache();
        }
        return toResponse(order);
    }

    public OrderResponse getOrder(Long orderId) {
        Order order = orderRepository.findByIdWithDetails(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        return toResponse(order);
    }

    public OrderResponse getOrderForUser(Long userId, String role, Long orderId) {
        Order order = orderRepository.findByIdWithDetails(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));

        boolean isAdmin = "ROLE_ADMIN".equals(role);
        boolean isOwner = order.getUser() != null && userId != null && userId.equals(order.getUser().getId());

        if (!isAdmin && !isOwner) {
            throw new BusinessException("Order does not belong to the user");
        }

        boolean showTracking = isAdmin || settingsService.isTrackingVisibleToCustomer();
        return toResponse(order, showTracking);
    }

    private OrderResponse toResponse(Order order) {
        return toResponse(order, true);
    }

    private OrderResponse toResponse(Order order, boolean includeTracking) {
        OrderResponse response = new OrderResponse();
        response.setId(order.getId());
        response.setDeliveryFee(order.getDeliveryFee());
        response.setTotalAmount(order.getTotalAmount());
        response.setStatus(order.getStatus().name());
        response.setPaymentStatus(order.getPaymentStatus().name());
        response.setPaymentId(order.getPaymentId());
        response.setCourierName(includeTracking ? order.getCourierName() : null);
        response.setTrackingId(includeTracking ? order.getTrackingId() : null);
        response.setOrderDate(order.getOrderDate());

        // Address info
        OrderResponse.AddressInfo addressInfo = new OrderResponse.AddressInfo();
        Address addr = order.getAddress();
        addressInfo.setFullName(addr.getFullName());
        addressInfo.setPhone(addr.getPhone());
        addressInfo.setAddressLine(addr.getAddressLine());
        addressInfo.setCity(addr.getCity());
        addressInfo.setState(addr.getState());
        addressInfo.setPincode(addr.getPincode());
        response.setAddress(addressInfo);

        // Customer info
        OrderResponse.CustomerInfo customerInfo = new OrderResponse.CustomerInfo();
        User user = order.getUser();
        customerInfo.setId(user.getId());
        customerInfo.setName(user.getName());
        customerInfo.setPhone(user.getPhone());
        customerInfo.setEmail(user.getEmail());
        response.setCustomer(customerInfo);

        // Items
        response.setItems(order.getItems().stream().map(item -> {
            OrderResponse.OrderItemInfo itemInfo = new OrderResponse.OrderItemInfo();
            itemInfo.setProductId(item.getProduct() != null ? item.getProduct().getId() : null);
            itemInfo.setProductName(item.getProductName());
            itemInfo.setQuantityKg(item.getQuantityKg());
            itemInfo.setPricePerKg(item.getPricePerKg());
            itemInfo.setLineTotal(item.getLineTotal());
            return itemInfo;
        }).collect(Collectors.toList()));

        return response;
    }
}
