package com.skmstore.controller;

import com.skmstore.dto.response.ApiResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class HealthController {

    @GetMapping({"/", "/api/health"})
    public ResponseEntity<ApiResponse> health() {
        return ResponseEntity.ok(ApiResponse.success("SKM Mangoes API is running", Map.of("status", "UP")));
    }
}
