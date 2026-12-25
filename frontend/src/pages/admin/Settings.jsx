import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useSeason } from '../../context/SeasonContext';
import Loader from '../../components/common/Loader';

export default function Settings() {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const { refreshSeason } = useSeason();

  useEffect(() => {
    api.get('/admin/settings')
      .then(({ data }) => setSettings(data || {}))
      .catch(() => setFeedback({ type: 'error', text: 'Failed to load settings.' }))
      .finally(() => setLoading(false));
  }, []);

  const handleChange = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await api.put('/admin/settings', settings);
      setFeedback({ type: 'success', text: 'Settings saved successfully!' });
      refreshSeason();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader />;

  const seasonActive = settings.season_active;
  const deliveryFeeMode = settings.delivery_fee_mode || 'included';

  const settingLabels = {
    season_banner_text: '🏷️ Season Banner Text',
    show_tracking_to_customer: '📦 Show Tracking to Customer',
    delivery_zones: '🚚 Delivery Zones',
  };

  const storeInfoFields = [
    { key: 'store_name', label: '🏪 Store Name', type: 'text', placeholder: 'SKM Mangoes' },
    { key: 'store_phone', label: '📞 Store Phone', type: 'tel', placeholder: '+91 98765 43210' },
    { key: 'store_email', label: '📧 Store Email', type: 'email', placeholder: 'contact@skmmangoes.com' },
    { key: 'store_whatsapp', label: '💬 WhatsApp Number', type: 'tel', placeholder: '+91 98765 43210' },
  ];

  const isToggleSetting = (key) => key === 'show_tracking_to_customer';

  return (
    <div>
      <h1 className="text-3xl font-bold text-green-800 mb-6">Settings</h1>

      <div className="bg-white rounded-lg shadow p-4 sm:p-6 max-w-2xl space-y-6">
        {feedback && (
          <div
            className={`px-4 py-3 rounded-lg flex items-center justify-between text-sm font-medium ${
              feedback.type === 'success'
                ? 'bg-green-100 text-green-800 border border-green-200'
                : 'bg-red-100 text-red-800 border border-red-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-4 text-xs font-bold opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {/* Season Toggle */}
        {seasonActive !== undefined && (
          <div className="p-4 bg-yellow-50 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-green-800">🥭 Mango Season</h3>
                <p className="text-sm text-gray-500">
                  {seasonActive === 'true'
                    ? 'Season is ACTIVE — customers can place orders'
                    : 'Season is CLOSED — orders are disabled'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleChange('season_active', seasonActive === 'true' ? 'false' : 'true')}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  seasonActive === 'true' ? 'bg-green-600' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow ring-0 transition-transform duration-200 ${
                    seasonActive === 'true' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* General Settings */}
        <div className="space-y-4">
          {Object.entries(settings)
            .filter(([key]) => key !== 'season_active' && settingLabels[key])
            .map(([key, value]) => (
            <div key={key} className="flex flex-col sm:flex-row sm:items-center justify-between py-3 border-b gap-2">
              <label className="text-gray-700 font-medium">
                {settingLabels[key]}
              </label>
              {isToggleSetting(key) ? (
                <button
                  type="button"
                  onClick={() => handleChange(key, value === 'true' ? 'false' : 'true')}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    value === 'true' ? 'bg-green-600' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow ring-0 transition-transform duration-200 ${
                      value === 'true' ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              ) : (
                <input
                  value={value}
                  onChange={(e) => handleChange(key, e.target.value)}
                  className="px-3 py-1.5 border rounded-lg outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64 text-left sm:text-right"
                />
              )}
            </div>
          ))}
        </div>

        {/* Delivery Fee Configuration */}
        <div className="pt-2">
          <h2 className="text-lg font-semibold text-green-800 mb-3">🚚 Delivery Fee Configuration</h2>
          <div className="space-y-3 bg-gray-50 p-4 rounded-lg border border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="delivery_fee_mode" className="text-gray-700 font-medium text-sm">
                Delivery Fee Mode
              </label>
              <select
                id="delivery_fee_mode"
                value={deliveryFeeMode}
                onChange={(e) => handleChange('delivery_fee_mode', e.target.value)}
                className="px-3 py-1.5 border rounded-lg outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64 bg-white"
              >
                <option value="included">Included (Free Delivery)</option>
                <option value="flat">Flat Fee</option>
                <option value="free_above">Free Above Order Amount</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="delivery_fee_amount" className="text-gray-700 font-medium text-sm">
                Delivery Fee Amount (₹)
              </label>
              <input
                id="delivery_fee_amount"
                type="number"
                min="0"
                disabled={deliveryFeeMode === 'included'}
                value={settings.delivery_fee_amount ?? ''}
                onChange={(e) => handleChange('delivery_fee_amount', e.target.value)}
                placeholder="e.g. 80"
                className="px-3 py-1.5 border rounded-lg outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64 text-left sm:text-right bg-white disabled:bg-gray-100 disabled:text-gray-400"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="delivery_free_above" className="text-gray-700 font-medium text-sm">
                Free Delivery Above (₹)
              </label>
              <input
                id="delivery_free_above"
                type="number"
                min="0"
                disabled={deliveryFeeMode !== 'free_above'}
                value={settings.delivery_free_above ?? ''}
                onChange={(e) => handleChange('delivery_free_above', e.target.value)}
                placeholder="e.g. 1500"
                className="px-3 py-1.5 border rounded-lg outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64 text-left sm:text-right bg-white disabled:bg-gray-100 disabled:text-gray-400"
              />
            </div>
          </div>
        </div>

        {/* Store Info */}
        <div className="pt-2">
          <h2 className="text-lg font-semibold text-green-800 mb-3">🏪 Store Information</h2>
          <div className="space-y-3 bg-gray-50 p-4 rounded-lg border border-gray-100">
            {storeInfoFields.map((field) => (
              <div key={field.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label htmlFor={field.key} className="text-gray-700 font-medium text-sm">
                  {field.label}
                </label>
                <input
                  id={field.key}
                  type={field.type}
                  value={settings[field.key] ?? ''}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="px-3 py-1.5 border rounded-lg outline-none focus:ring-2 focus:ring-green-500 w-full sm:w-64 text-left sm:text-right bg-white"
                />
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-green-700 text-white px-6 py-2.5 rounded-lg font-semibold hover:bg-green-800 transition disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}
