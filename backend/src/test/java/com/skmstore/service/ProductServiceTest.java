package com.skmstore.service;

import com.skmstore.dto.request.ProductRequest;
import com.skmstore.dto.response.ProductResponse;
import com.skmstore.exception.ResourceNotFoundException;
import com.skmstore.model.Product;
import com.skmstore.repository.ProductRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    private ProductService productService;

    @BeforeEach
    void setUp() {
        productService = new ProductService(productRepository);
    }

    @Test
    void getProduct_shouldThrowWhenNotFound() {
        when(productRepository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> productService.getProduct(99L));
    }

    @Test
    void createProduct_shouldSaveAndReturnEffectivePrice() {
        ProductRequest req = new ProductRequest();
        req.setName("Alphonso");
        req.setDescription("Ratnagiri Alphonso");
        req.setOriginalPrice(new BigDecimal("500.00"));
        req.setSalePrice(new BigDecimal("420.00"));
        req.setStockKg(new BigDecimal("50.00"));
        req.setMinOrderKg(new BigDecimal("3.00"));
        req.setAttributes(Map.of("Origin", "Ratnagiri"));

        when(productRepository.save(any(Product.class))).thenAnswer(inv -> {
            Product p = inv.getArgument(0);
            p.setId(1L);
            return p;
        });

        ProductResponse response = productService.createProduct(req);

        assertEquals(1L, response.getId());
        assertEquals(new BigDecimal("420.00"), response.getEffectivePrice());
        assertTrue(response.isOnSale());
        assertTrue(response.isInStock());
        assertEquals("Ratnagiri", response.getAttributes().get("Origin"));
    }

    @Test
    void deleteProduct_shouldSoftDeleteProduct() {
        Product product = new Product();
        product.setId(5L);
        product.setName("Banganapalli");
        product.setOriginalPrice(new BigDecimal("250.00"));
        product.setActive(true);

        when(productRepository.findById(5L)).thenReturn(Optional.of(product));
        when(productRepository.save(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));

        productService.deleteProduct(5L);

        assertFalse(product.getActive());
    }

    @Test
    void toggleSpecial_shouldFlipSpecialFlag() {
        Product product = new Product();
        product.setId(5L);
        product.setName("Imam Pasand");
        product.setOriginalPrice(new BigDecimal("400.00"));
        product.setSpecial(false);

        when(productRepository.findById(5L)).thenReturn(Optional.of(product));
        when(productRepository.save(any(Product.class))).thenAnswer(inv -> inv.getArgument(0));

        ProductResponse response = productService.toggleSpecial(5L);

        assertTrue(response.isSpecial());
    }
}
