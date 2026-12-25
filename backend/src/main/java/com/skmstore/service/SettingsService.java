package com.skmstore.service;

import com.skmstore.constants.StoreConstants;
import com.skmstore.exception.BusinessException;
import com.skmstore.model.AppSetting;
import com.skmstore.repository.AppSettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

@Service
public class SettingsService {

    private final AppSettingRepository appSettingRepository;

    public SettingsService(AppSettingRepository appSettingRepository) {
        this.appSettingRepository = appSettingRepository;
    }

    public String getSetting(String key) {
        return appSettingRepository.findBySettingKey(key)
                .map(AppSetting::getSettingValue)
                .orElse(null);
    }

    public String getSetting(String key, String defaultValue) {
        return appSettingRepository.findBySettingKey(key)
                .map(AppSetting::getSettingValue)
                .orElse(defaultValue);
    }

    @Transactional
    public void setSetting(String key, String value) {
        AppSetting setting = appSettingRepository.findBySettingKey(key)
                .orElse(new AppSetting(key, value));
        setting.setSettingValue(value);
        appSettingRepository.save(setting);
    }

    public boolean isSeasonActive() {
        return "true".equalsIgnoreCase(getSetting("season_active", "false"));
    }

    public boolean isTrackingVisibleToCustomer() {
        return "true".equalsIgnoreCase(getSetting("show_tracking_to_customer", "true"));
    }

    public void validateDeliveryZone(String state) {
        String zonesCsv = getSetting("delivery_zones", StoreConstants.DEFAULT_DELIVERY_ZONES_CSV);
        String trimmedState = state == null ? "" : state.trim();
        boolean valid = !trimmedState.isEmpty() && Arrays.stream(zonesCsv.split(","))
                .map(String::trim)
                .filter(z -> !z.isEmpty())
                .anyMatch(z -> z.equalsIgnoreCase(trimmedState));
        if (!valid) {
            throw new BusinessException("Delivery is available only in: " + zonesCsv);
        }
    }

    public BigDecimal calculateDeliveryFee(BigDecimal subtotal) {
        String mode = getSetting("delivery_fee_mode", "included").trim().toLowerCase();
        BigDecimal feeAmount = parseDecimal(getSetting("delivery_fee_amount", "0"));
        if (feeAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        if ("flat".equals(mode)) {
            return feeAmount;
        }
        if ("free_above".equals(mode)) {
            BigDecimal freeAbove = parseDecimal(getSetting("delivery_free_above", "0"));
            if (subtotal.compareTo(freeAbove) >= 0) {
                return BigDecimal.ZERO;
            }
            return feeAmount;
        }
        return BigDecimal.ZERO;
    }

    private BigDecimal parseDecimal(String raw) {
        if (raw == null || raw.isBlank()) {
            return BigDecimal.ZERO;
        }
        try {
            return new BigDecimal(raw.trim());
        } catch (NumberFormatException e) {
            return BigDecimal.ZERO;
        }
    }

    public Map<String, String> getAllSettings() {
        Map<String, String> settings = new HashMap<>();
        appSettingRepository.findAll().forEach(s ->
                settings.put(s.getSettingKey(), s.getSettingValue()));
        return settings;
    }

    public Map<String, String> getPublicSettings() {
        Map<String, String> publicSettings = new HashMap<>();
        publicSettings.put("season_active", getSetting("season_active", "false"));
        publicSettings.put("season_banner_text", getSetting("season_banner_text", "Mango Season coming soon! 🥭"));
        publicSettings.put("delivery_zones", getSetting("delivery_zones", StoreConstants.DEFAULT_DELIVERY_ZONES_CSV));
        publicSettings.put("delivery_fee_mode", getSetting("delivery_fee_mode", "included"));
        publicSettings.put("delivery_fee_amount", getSetting("delivery_fee_amount", "0"));
        publicSettings.put("delivery_free_above", getSetting("delivery_free_above", "0"));
        publicSettings.put("show_tracking_to_customer", getSetting("show_tracking_to_customer", "true"));
        publicSettings.put("store_name", getSetting("store_name", StoreConstants.STORE_NAME));
        publicSettings.put("store_phone", getSetting("store_phone", StoreConstants.STORE_PHONE));
        publicSettings.put("store_email", getSetting("store_email", StoreConstants.STORE_EMAIL));
        publicSettings.put("store_whatsapp", getSetting("store_whatsapp", StoreConstants.STORE_WHATSAPP));
        return publicSettings;
    }

    @Transactional
    public void updateSettings(Map<String, String> settings) {
        settings.forEach(this::setSetting);
    }
}
