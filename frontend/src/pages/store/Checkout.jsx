import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { useCart } from '../../context/CartContext';
import { useSeason } from '../../context/SeasonContext';
import { DELIVERY_ZONES } from '../../constants';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function computeDeliveryFee(subtotal, settings) {
  const mode = (settings?.delivery_fee_mode || 'FREE').toUpperCase();
  const amount = Number(settings?.delivery_fee_amount || 0);
  const freeAbove = Number(settings?.delivery_free_above || 0);

  if (mode === 'FLAT') return amount;
  if (mode === 'FREE_ABOVE') {
    return freeAbove > 0 && subtotal >= freeAbove ? 0 : amount;
  }
  return 0;
}

export default function Checkout() {
  const { items, totalPrice, clearCart } = useCart();
  const { seasonActive, settings } = useSeason();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newAddress, setNewAddress] = useState({
    fullName: '', phone: '', addressLine: '',
    city: '', state: 'Tamil Nadu', pincode: '',
  });
  const [loading, setLoading] = useState(false);
  const [addressLoading, setAddressLoading] = useState(true);
  const [error, setError] = useState('');

  // Payment & confirmation state
  const [paymentData, setPaymentData] = useState(null);
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  useEffect(() => {
    if (confirmedOrder) return;
    if (items.length === 0 || seasonActive === false) {
      navigate('/cart');
      return;
    }
    let cancelled = false;
    api.get('/addresses')
      .then(({ data }) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setAddresses(list);
        if (list.length > 0) {
          const def = list.find((a) => a.isDefault) || list[0];
          setSelectedAddress(def.id);
        } else {
          setShowNewAddress(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setError('Failed to load addresses. Please try again.');
        setShowNewAddress(true);
      })
      .finally(() => {
        if (!cancelled) setAddressLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [items.length, seasonActive, confirmedOrder, navigate]);

  const selectedAddrObj = useMemo(
    () => addresses.find((a) => a.id === selectedAddress) || null,
    [addresses, selectedAddress]
  );

  const deliveryFee = useMemo(() => {
    if (paymentData?.deliveryFee != null) return Number(paymentData.deliveryFee);
    return computeDeliveryFee(totalPrice, settings);
  }, [paymentData, totalPrice, settings]);

  const grandTotal = useMemo(() => {
    if (paymentData?.totalAmount != null) return Number(paymentData.totalAmount);
    return totalPrice + deliveryFee;
  }, [paymentData, totalPrice, deliveryFee]);

  const handleAddAddress = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/addresses', newAddress);
      setAddresses((prev) => [...prev, data]);
      setSelectedAddress(data.id);
      setShowNewAddress(false);
      setNewAddress({
        fullName: '', phone: '', addressLine: '',
        city: '', state: 'Tamil Nadu', pincode: '',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save address');
    }
  };

  const finalizeOrder = async ({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) => {
    const orderItems = items.map((i) => ({
      productId: i.id,
      quantityKg: i.quantity,
    }));
    const { data } = await api.post('/orders', {
      addressId: selectedAddress,
      items: orderItems,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    setConfirmedOrder({
      ...(data || {}),
      fallbackTotal: grandTotal,
      fallbackAddress: selectedAddrObj,
    });
    clearCart();
    setStep(3);
  };

  const handlePayAndPlaceOrder = async () => {
    if (!selectedAddress) {
      setError('Please select a delivery address');
      setStep(1);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const orderItems = items.map((i) => ({
        productId: i.id,
        quantityKg: i.quantity,
      }));
      const { data } = await api.post('/payments/create-order', {
        addressId: selectedAddress,
        items: orderItems,
      });
      setPaymentData(data);

      if (data?.mockMode) {
        setStep(3);
        setLoading(false);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded) {
        setError('Failed to load Razorpay Checkout. Please check your connection and try again.');
        setLoading(false);
        return;
      }

      const options = {
        key: data.keyId,
        amount: data.amount,
        currency: data.currency || 'INR',
        name: 'SKM Mangoes Store',
        description: 'Fresh Farm Mangoes Order',
        order_id: data.razorpayOrderId,
        prefill: {
          name: selectedAddrObj?.fullName || '',
          contact: selectedAddrObj?.phone || '',
        },
        theme: { color: '#15803d' },
        handler: async (response) => {
          setLoading(true);
          try {
            await finalizeOrder({
              razorpayOrderId: response.razorpay_order_id || data.razorpayOrderId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
          } catch (err) {
            setError(err.response?.data?.message || 'Payment succeeded but order confirmation failed.');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed. Please try again.');
        setLoading(false);
      });
      rzp.open();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to initiate payment');
      setLoading(false);
    }
  };

  const handleMockSuccess = async () => {
    setError('');
    setLoading(true);
    try {
      await finalizeOrder({
        razorpayOrderId: paymentData?.razorpayOrderId,
        razorpayPaymentId: 'pay_mock_' + Date.now(),
        razorpaySignature: 'mock_sig',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to confirm order');
    } finally {
      setLoading(false);
    }
  };

  const handleMockFailure = () => {
    setError('Simulated payment failed. Please try again or choose another method.');
    setPaymentData(null);
    setStep(2);
  };

  const steps = [
    { num: 1, label: 'Delivery Address' },
    { num: 2, label: 'Order Review' },
    { num: 3, label: 'Payment & Confirmation' },
  ];

  const freeAboveThreshold = Number(settings?.delivery_free_above || 0);
  const isFreeAboveMode = (settings?.delivery_fee_mode || '').toUpperCase() === 'FREE_ABOVE';

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-green-800 mb-6">Checkout</h1>

      {/* 3-Step Indicator */}
      <div className="mb-8 bg-white rounded-lg shadow-sm p-4">
        <div className="grid grid-cols-3 gap-2">
          {steps.map((s) => {
            const active = step === s.num;
            const completed = step > s.num || (s.num === 3 && Boolean(confirmedOrder));
            return (
              <div key={s.num} className="flex items-center gap-2 justify-center">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    completed
                      ? 'bg-green-600 text-white'
                      : active
                      ? 'bg-yellow-400 text-green-900 ring-2 ring-green-600'
                      : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {completed ? '✓' : s.num}
                </span>
                <span
                  className={`text-xs sm:text-sm font-semibold ${
                    active || completed ? 'text-green-800' : 'text-gray-400'
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="bg-red-100 border border-red-200 text-red-700 p-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      {/* STEP 1: Delivery Address */}
      {step === 1 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-green-800 mb-4">Step 1: Delivery Address</h2>

          {addressLoading ? (
            <p className="text-gray-500 py-6 text-center">Loading saved addresses...</p>
          ) : (
            <>
              {addresses.map((addr) => (
                <label
                  key={addr.id}
                  className={`block p-4 mb-3 border-2 rounded-lg cursor-pointer transition ${
                    selectedAddress === addr.id ? 'border-green-600 bg-green-50' : 'border-gray-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={selectedAddress === addr.id}
                    onChange={() => setSelectedAddress(addr.id)}
                    className="mr-2"
                  />
                  <span className="font-semibold">{addr.fullName}</span>
                  <p className="text-sm text-gray-600 mt-1">
                    {addr.addressLine}, {addr.city}, {addr.state} - {addr.pincode}
                  </p>
                  <p className="text-sm text-gray-500">📞 {addr.phone}</p>
                </label>
              ))}

              {!showNewAddress ? (
                <button
                  type="button"
                  onClick={() => setShowNewAddress(true)}
                  className="text-green-700 font-semibold hover:underline mt-2"
                >
                  + Add new address
                </button>
              ) : (
                <form onSubmit={handleAddAddress} className="bg-gray-50 p-4 rounded-lg space-y-3 mt-3">
                  <input
                    placeholder="Full Name"
                    required
                    value={newAddress.fullName}
                    onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <input
                    placeholder="Phone"
                    required
                    value={newAddress.phone}
                    onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <input
                    placeholder="Address"
                    required
                    value={newAddress.addressLine}
                    onChange={(e) => setNewAddress({ ...newAddress, addressLine: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      placeholder="City"
                      required
                      value={newAddress.city}
                      onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                      className="px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                    />
                    <select
                      value={newAddress.state}
                      onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                      className="px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                    >
                      {DELIVERY_ZONES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    placeholder="Pincode"
                    required
                    value={newAddress.pincode}
                    onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <div className="flex gap-3">
                    <button
                      type="submit"
                      className="bg-green-700 text-white px-4 py-2 rounded-lg font-semibold hover:bg-green-800 transition"
                    >
                      Save Address
                    </button>
                    {addresses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowNewAddress(false)}
                        className="text-gray-500 hover:text-gray-700"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              )}

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  disabled={!selectedAddress}
                  onClick={() => {
                    setError('');
                    setStep(2);
                  }}
                  className="bg-yellow-400 text-green-900 px-6 py-3 rounded-lg font-bold hover:bg-yellow-300 transition disabled:opacity-50"
                >
                  Continue to Order Review →
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* STEP 2: Order Review */}
      {step === 2 && (
        <div className="space-y-6">
          {selectedAddrObj && (
            <div className="bg-white rounded-lg shadow p-5 flex justify-between items-start gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">
                  Delivering To
                </p>
                <p className="font-semibold text-gray-800">{selectedAddrObj.fullName}</p>
                <p className="text-sm text-gray-600">
                  {selectedAddrObj.addressLine}, {selectedAddrObj.city}, {selectedAddrObj.state} - {selectedAddrObj.pincode}
                </p>
                <p className="text-sm text-gray-500">📞 {selectedAddrObj.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-sm text-green-700 font-semibold hover:underline shrink-0"
              >
                Change
              </button>
            </div>
          )}

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-green-800 mb-4">Step 2: Order Review</h2>

            <div className="divide-y">
              {items.map((item) => {
                const price = item.effectivePrice || item.originalPrice;
                return (
                  <div key={item.id} className="flex justify-between py-3">
                    <div>
                      <p className="font-medium text-gray-800">{item.name}</p>
                      <p className="text-xs text-gray-500">₹{price}/kg × {item.quantity} kg</p>
                    </div>
                    <span className="font-semibold text-gray-800">₹{price * item.quantity}</span>
                  </div>
                );
              })}
            </div>

            <div className="border-t mt-4 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{totalPrice}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Delivery Fee</span>
                <span>{deliveryFee === 0 ? 'Free' : `₹${deliveryFee}`}</span>
              </div>
              {isFreeAboveMode && freeAboveThreshold > 0 && deliveryFee > 0 && (
                <p className="text-xs text-amber-700">
                  Add ₹{freeAboveThreshold - totalPrice} more for free delivery!
                </p>
              )}
              <div className="flex justify-between pt-3 border-t text-xl font-bold text-green-700">
                <span>Total</span>
                <span>₹{grandTotal}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-5 py-3 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={handlePayAndPlaceOrder}
                disabled={loading}
                className="flex-1 sm:flex-initial bg-yellow-400 text-green-900 px-8 py-3 rounded-lg font-bold hover:bg-yellow-300 transition disabled:opacity-50"
              >
                {loading ? 'Processing...' : `Pay ₹${grandTotal} & Place Order`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Payment (Mock Modal) & Order Confirmation */}
      {step === 3 && !confirmedOrder && paymentData?.mockMode && (
        <div className="bg-white rounded-xl shadow-lg p-6 max-w-lg mx-auto border-2 border-blue-100">
          <div className="flex items-center justify-between border-b pb-4 mb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider bg-blue-100 text-blue-800 px-2 py-1 rounded">
                Simulated Razorpay
              </span>
              <h2 className="text-xl font-bold text-gray-800 mt-2">Complete Test Payment</h2>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Amount</p>
              <p className="text-2xl font-bold text-green-700">₹{grandTotal}</p>
            </div>
          </div>

          <p className="text-sm text-gray-600 mb-2">
            Order Reference: <span className="font-mono font-semibold">{paymentData.razorpayOrderId}</span>
          </p>
          <p className="text-xs text-gray-500 mb-6">
            Razorpay is running in mock/test mode. Choose an outcome below to test order placement.
          </p>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleMockSuccess}
              disabled={loading}
              className="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition disabled:opacity-50"
            >
              {loading ? 'Confirming Order...' : '✅ Simulate Payment Success'}
            </button>
            <button
              type="button"
              onClick={handleMockFailure}
              disabled={loading}
              className="w-full bg-red-50 text-red-700 border border-red-200 py-3 rounded-lg font-semibold hover:bg-red-100 transition disabled:opacity-50"
            >
              ❌ Simulate Payment Failure
            </button>
          </div>
        </div>
      )}

      {step === 3 && confirmedOrder && (
        <div className="bg-white rounded-xl shadow-lg p-8 text-center max-w-xl mx-auto">
          <div className="text-6xl mb-4">🎉</div>
          <h2 className="text-2xl font-bold text-green-800 mb-2">Order Confirmed!</h2>
          <p className="text-gray-600 mb-6">
            Thank you for shopping with SKM Mangoes Store. Your fresh mangoes are being prepared!
          </p>

          <div className="bg-green-50 rounded-lg p-5 text-left space-y-3 mb-6">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Order ID</span>
              <span className="font-bold text-green-900">#{confirmedOrder.id}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Total Paid</span>
              <span className="font-bold text-green-900">
                ₹{confirmedOrder.totalAmount ?? confirmedOrder.fallbackTotal}
              </span>
            </div>
            {(confirmedOrder.address || confirmedOrder.fallbackAddress) && (
              <div className="pt-2 border-t border-green-200 text-sm">
                <p className="text-gray-600 font-semibold mb-1">Delivery Address</p>
                {(() => {
                  const addr = confirmedOrder.address || confirmedOrder.fallbackAddress;
                  return (
                    <p className="text-gray-700">
                      {addr.fullName}, {addr.addressLine}, {addr.city}, {addr.state} - {addr.pincode} ({addr.phone})
                    </p>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/orders"
              className="bg-green-700 text-white px-6 py-3 rounded-lg font-bold hover:bg-green-800 transition"
            >
              View My Orders
            </Link>
            <Link
              to="/products"
              className="bg-yellow-400 text-green-900 px-6 py-3 rounded-lg font-bold hover:bg-yellow-300 transition"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
