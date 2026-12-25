package com.skmstore.service;

import com.skmstore.dto.request.LoginRequest;
import com.skmstore.dto.request.RegisterRequest;
import com.skmstore.dto.response.AuthResponse;
import com.skmstore.exception.BusinessException;
import com.skmstore.model.Role;
import com.skmstore.model.User;
import com.skmstore.repository.UserRepository;
import com.skmstore.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtUtil jwtUtil;

    @Mock
    private AuthenticationManager authenticationManager;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository, passwordEncoder, jwtUtil, authenticationManager, "test-google-client-id");
    }

    @Test
    void register_shouldCreateUserAndReturnToken() {
        RegisterRequest req = new RegisterRequest();
        req.setName("Arjun");
        req.setPhone("9123456789");
        req.setEmail("arjun@example.com");
        req.setPassword("secret123");

        when(userRepository.existsByPhone("9123456789")).thenReturn(false);
        when(userRepository.existsByEmail("arjun@example.com")).thenReturn(false);
        when(passwordEncoder.encode("secret123")).thenReturn("encoded_pw");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });
        when(jwtUtil.generateToken("9123456789", "ROLE_USER", 42L)).thenReturn("jwt-token");

        AuthResponse response = authService.register(req);

        assertEquals("jwt-token", response.getToken());
        assertEquals(42L, response.getUserId());
        assertEquals("ROLE_USER", response.getRole());
    }

    @Test
    void register_shouldRejectDuplicatePhoneOrEmail() {
        RegisterRequest req = new RegisterRequest();
        req.setName("Arjun");
        req.setPhone("9123456789");
        req.setEmail("arjun@example.com");
        req.setPassword("secret123");

        when(userRepository.existsByPhone("9123456789")).thenReturn(true);
        assertThrows(BusinessException.class, () -> authService.register(req));

        when(userRepository.existsByPhone("9123456789")).thenReturn(false);
        when(userRepository.existsByEmail("arjun@example.com")).thenReturn(true);
        assertThrows(BusinessException.class, () -> authService.register(req));
    }

    @Test
    void login_shouldAuthenticateActiveUser() {
        LoginRequest req = new LoginRequest();
        req.setPhone("9123456789");
        req.setPassword("secret123");

        User user = new User("Arjun", "9123456789", "encoded", Role.ROLE_USER);
        user.setId(7L);
        user.setActive(true);

        when(userRepository.findByPhone("9123456789")).thenReturn(Optional.of(user));
        when(jwtUtil.generateToken("9123456789", "ROLE_USER", 7L)).thenReturn("jwt-login");

        AuthResponse response = authService.login(req);

        verify(authenticationManager).authenticate(any(UsernamePasswordAuthenticationToken.class));
        assertEquals("jwt-login", response.getToken());
    }

    @Test
    void login_shouldRejectDeactivatedUser() {
        LoginRequest req = new LoginRequest();
        req.setPhone("9123456789");
        req.setPassword("secret123");

        User user = new User("Arjun", "9123456789", "encoded", Role.ROLE_USER);
        user.setId(7L);
        user.setActive(false);

        when(userRepository.findByPhone("9123456789")).thenReturn(Optional.of(user));

        BusinessException ex = assertThrows(BusinessException.class, () -> authService.login(req));
        assertEquals("Account is deactivated", ex.getMessage());
    }
}
