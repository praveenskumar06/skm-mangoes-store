package com.skmstore.service;

import com.skmstore.dto.request.AddressRequest;
import com.skmstore.exception.BusinessException;
import com.skmstore.exception.ResourceNotFoundException;
import com.skmstore.model.Address;
import com.skmstore.model.User;
import com.skmstore.repository.AddressRepository;
import com.skmstore.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AddressService {

    private final AddressRepository addressRepository;
    private final UserRepository userRepository;
    private final SettingsService settingsService;

    public AddressService(AddressRepository addressRepository,
                          UserRepository userRepository,
                          SettingsService settingsService) {
        this.addressRepository = addressRepository;
        this.userRepository = userRepository;
        this.settingsService = settingsService;
    }

    public List<Address> getUserAddresses(Long userId) {
        return addressRepository.findByUserId(userId);
    }

    @Transactional
    public Address addAddress(Long userId, AddressRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        settingsService.validateDeliveryZone(request.getState());

        List<Address> existing = addressRepository.findByUserId(userId);
        boolean isFirst = existing.isEmpty();

        // If marked as default, unset other defaults in one query
        if (request.getIsDefault() != null && request.getIsDefault()) {
            addressRepository.clearDefaultsByUserId(userId);
        }

        Address address = new Address();
        address.setUser(user);
        address.setFullName(request.getFullName());
        address.setPhone(request.getPhone());
        address.setAddressLine(request.getAddressLine());
        address.setCity(request.getCity());
        address.setState(request.getState());
        address.setPincode(request.getPincode());
        // First address is always default
        address.setIsDefault(isFirst || Boolean.TRUE.equals(request.getIsDefault()));

        syncUserPhoneIfMissing(user, request.getPhone());

        return addressRepository.save(address);
    }

    @Transactional
    public Address updateAddress(Long userId, Long addressId, AddressRequest request) {
        Address address = addressRepository.findById(addressId)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found"));

        if (!address.getUser().getId().equals(userId)) {
            throw new BusinessException("Address does not belong to the user");
        }

        settingsService.validateDeliveryZone(request.getState());

        if (Boolean.TRUE.equals(request.getIsDefault())) {
            addressRepository.clearDefaultsByUserId(userId);
        }

        address.setFullName(request.getFullName());
        address.setPhone(request.getPhone());
        address.setAddressLine(request.getAddressLine());
        address.setCity(request.getCity());
        address.setState(request.getState());
        address.setPincode(request.getPincode());
        if (request.getIsDefault() != null) {
            address.setIsDefault(request.getIsDefault());
        }

        syncUserPhoneIfMissing(address.getUser(), request.getPhone());

        return addressRepository.save(address);
    }

    private void syncUserPhoneIfMissing(User user, String addressPhone) {
        if (user == null || addressPhone == null || addressPhone.isBlank()) {
            return;
        }
        if (user.getPhone() == null || user.getPhone().isBlank()) {
            String trimmed = addressPhone.trim();
            if (userRepository.findByPhone(trimmed).isEmpty()) {
                user.setPhone(trimmed);
                userRepository.save(user);
            }
        }
    }

    @Transactional
    public void deleteAddress(Long userId, Long addressId) {
        Address address = addressRepository.findById(addressId)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found"));

        if (!address.getUser().getId().equals(userId)) {
            throw new BusinessException("Address does not belong to the user");
        }

        addressRepository.delete(address);
    }
}
