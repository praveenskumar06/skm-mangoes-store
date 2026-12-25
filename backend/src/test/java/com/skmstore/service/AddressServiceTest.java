package com.skmstore.service;

import com.skmstore.dto.request.AddressRequest;
import com.skmstore.exception.BusinessException;
import com.skmstore.model.Address;
import com.skmstore.model.User;
import com.skmstore.repository.AddressRepository;
import com.skmstore.repository.AppSettingRepository;
import com.skmstore.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collections;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AddressServiceTest {

    @Mock
    private AddressRepository addressRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AppSettingRepository appSettingRepository;

    private SettingsService settingsService;
    private AddressService addressService;

    @BeforeEach
    void setUp() {
        settingsService = new SettingsService(appSettingRepository);
        addressService = new AddressService(addressRepository, userRepository, settingsService);
    }

    @Test
    void addAddress_shouldValidateDeliveryZoneAndSaveFirstAsDefault() {
        User user = new User();
        user.setId(1L);

        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(appSettingRepository.findBySettingKey("delivery_zones")).thenReturn(Optional.empty());
        when(addressRepository.findByUserId(1L)).thenReturn(Collections.emptyList());
        when(addressRepository.save(any(Address.class))).thenAnswer(inv -> inv.getArgument(0));

        AddressRequest req = createAddressRequest("  tamil nadu  ");
        Address saved = addressService.addAddress(1L, req);

        assertTrue(saved.getIsDefault());
        assertEquals("  tamil nadu  ", saved.getState());
    }

    @Test
    void addAddress_shouldRejectStateOutsideDeliveryZones() {
        User user = new User();
        user.setId(1L);

        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(appSettingRepository.findBySettingKey("delivery_zones")).thenReturn(Optional.empty());

        AddressRequest req = createAddressRequest("Delhi");

        BusinessException ex = assertThrows(BusinessException.class,
                () -> addressService.addAddress(1L, req));
        assertTrue(ex.getMessage().contains("Delivery is available only in"));
        verify(addressRepository, never()).save(any());
    }

    @Test
    void updateAddress_shouldRejectNonOwnerAndInvalidZone() {
        User owner = new User();
        owner.setId(1L);
        Address existing = new Address();
        existing.setId(10L);
        existing.setUser(owner);

        when(addressRepository.findById(10L)).thenReturn(Optional.of(existing));

        AddressRequest req = createAddressRequest("Karnataka");
        assertThrows(BusinessException.class, () -> addressService.updateAddress(2L, 10L, req));

        when(appSettingRepository.findBySettingKey("delivery_zones")).thenReturn(Optional.empty());
        AddressRequest badZoneReq = createAddressRequest("Kerala");
        assertThrows(BusinessException.class, () -> addressService.updateAddress(1L, 10L, badZoneReq));
    }

    @Test
    void deleteAddress_shouldRejectOtherUsersAddress() {
        User owner = new User();
        owner.setId(1L);
        Address existing = new Address();
        existing.setId(10L);
        existing.setUser(owner);

        when(addressRepository.findById(10L)).thenReturn(Optional.of(existing));

        assertThrows(BusinessException.class, () -> addressService.deleteAddress(2L, 10L));
        verify(addressRepository, never()).delete(any());
    }

    @Test
    void addAddress_shouldSyncPhoneToGoogleUserWhenPhoneMissing() {
        User googleUser = new User();
        googleUser.setId(5L);
        googleUser.setPhone(null);

        when(userRepository.findById(5L)).thenReturn(Optional.of(googleUser));
        when(appSettingRepository.findBySettingKey("delivery_zones")).thenReturn(Optional.empty());
        when(addressRepository.findByUserId(5L)).thenReturn(Collections.emptyList());
        when(userRepository.findByPhone("9876543210")).thenReturn(Optional.empty());
        when(addressRepository.save(any(Address.class))).thenAnswer(inv -> inv.getArgument(0));

        addressService.addAddress(5L, createAddressRequest("Tamil Nadu"));

        assertEquals("9876543210", googleUser.getPhone());
        verify(userRepository).save(googleUser);
    }

    private AddressRequest createAddressRequest(String state) {
        AddressRequest req = new AddressRequest();
        req.setFullName("Test User");
        req.setPhone("9876543210");
        req.setAddressLine("10 Orchard Road");
        req.setCity("Chennai");
        req.setState(state);
        req.setPincode("600001");
        return req;
    }
}
