package com.skmstore.controller;

import com.skmstore.dto.request.CreatePaymentOrderRequest;
import com.skmstore.dto.response.ApiResponse;
import com.skmstore.dto.response.PaymentOrderResponse;
import com.skmstore.exception.BusinessException;
import com.skmstore.security.JwtUtil;
import com.skmstore.service.OrderService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);
    private static final String RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

    private final OrderService orderService;
    private final JwtUtil jwtUtil;
    private final String keyId;
    private final String keySecret;
    private final RestTemplate restTemplate;

    public PaymentController(OrderService orderService,
                             JwtUtil jwtUtil,
                             @Value("${app.razorpay.key-id:}") String keyId,
                             @Value("${app.razorpay.key-secret:}") String keySecret) {
        this.orderService = orderService;
        this.jwtUtil = jwtUtil;
        this.keyId = keyId != null ? keyId.trim() : "";
        this.keySecret = keySecret != null ? keySecret.trim() : "";
        this.restTemplate = new RestTemplate();
    }

    @PostMapping("/create-order")
    public ResponseEntity<ApiResponse> createOrder(
            @RequestHeader("Authorization") String authHeader,
            @Valid @RequestBody CreatePaymentOrderRequest request) {
        String token = authHeader.replace("Bearer ", "");
        Long userId = jwtUtil.getUserIdFromToken(token);

        OrderService.OrderPricing pricing = orderService.previewOrderPricing(
                userId, request.getAddressId(), request.getItems());

        long amountPaise = pricing.totalAmount()
                .multiply(new BigDecimal("100"))
                .setScale(0, RoundingMode.HALF_UP)
                .longValueExact();

        if (keyId.isBlank() || keySecret.isBlank()) {
            String mockOrderId = "order_mock_" + UUID.randomUUID().toString().replace("-", "");
            PaymentOrderResponse response = new PaymentOrderResponse(
                    true,
                    mockOrderId,
                    amountPaise,
                    "INR",
                    "rzp_test_mock",
                    pricing.subtotal(),
                    pricing.deliveryFee(),
                    pricing.totalAmount()
            );
            return ResponseEntity.ok(ApiResponse.success("Payment order created", response));
        }

        String razorpayOrderId = createRazorpayOrder(amountPaise);
        PaymentOrderResponse response = new PaymentOrderResponse(
                false,
                razorpayOrderId,
                amountPaise,
                "INR",
                keyId,
                pricing.subtotal(),
                pricing.deliveryFee(),
                pricing.totalAmount()
        );
        return ResponseEntity.ok(ApiResponse.success("Payment order created", response));
    }

    private String createRazorpayOrder(long amountPaise) {
        try {
            String auth = Base64.getEncoder().encodeToString(
                    (keyId + ":" + keySecret).getBytes(StandardCharsets.UTF_8));
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("Authorization", "Basic " + auth);

            Map<String, Object> body = Map.of(
                    "amount", amountPaise,
                    "currency", "INR",
                    "receipt", "skm_" + System.currentTimeMillis()
            );

            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);
            ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                    RAZORPAY_ORDERS_URL,
                    HttpMethod.POST,
                    entity,
                    new ParameterizedTypeReference<>() {}
            );

            Map<String, Object> responseBody = response.getBody();
            if (responseBody == null || responseBody.get("id") == null) {
                throw new BusinessException("Failed to create payment order with Razorpay");
            }
            return responseBody.get("id").toString();
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.error("Razorpay order creation failed", e);
            throw new BusinessException("Failed to initiate payment with Razorpay");
        }
    }
}
