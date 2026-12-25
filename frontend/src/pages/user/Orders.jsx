import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useSeason } from '../../context/SeasonContext';
import Loader from '../../components/common/Loader';

const STATUS_COLORS = {
  CONFIRMED: 'bg-yellow-100 text-yellow-800',
  SHIPPED: 'bg-purple-100 text-purple-800',
  OUT_FOR_DELIVERY: 'bg-indigo-100 text-indigo-800',
  DELIVERED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

const ORDER_STAGES = [
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'SHIPPED', label: 'Shipped' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

export default function Orders() {
  const { settings } = useSeason();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const showTracking = settings?.show_tracking_to_customer !== 'false';

  useEffect(() => {
    api.get('/orders')
      .then(({ data }) => setOrders(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader />;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-green-800 mb-6">My Orders</h1>

      {orders.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          <p className="text-5xl mb-4">📦</p>
          <p className="text-lg">No orders yet. Start shopping!</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const currentStageIdx = ORDER_STAGES.findIndex((s) => s.key === order.status);
            const isCancelled = order.status === 'CANCELLED';

            return (
              <div key={order.id} className="bg-white rounded-lg shadow p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-sm text-gray-500">Order #{order.id}</p>
                    <p className="text-sm text-gray-500">
                      {new Date(order.orderDate).toLocaleDateString('en-IN', {
                        day: 'numeric', month: 'short', year: 'numeric',
                      })}
                    </p>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-semibold ${STATUS_COLORS[order.status] || 'bg-gray-100 text-gray-800'}`}>
                    {order.status?.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* 4-stage visual progress bar or Cancelled badge */}
                {isCancelled ? (
                  <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold flex items-center gap-2">
                    <span>❌</span>
                    <span>This order has been cancelled.</span>
                  </div>
                ) : (
                  <div className="mb-5 pt-2">
                    <div className="grid grid-cols-4 gap-2 relative">
                      {ORDER_STAGES.map((stage, idx) => {
                        const completed = currentStageIdx >= idx;
                        const active = currentStageIdx === idx;
                        return (
                          <div key={stage.key} className="flex flex-col items-center text-center">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-1 transition ${
                                completed
                                  ? 'bg-green-600 text-white'
                                  : 'bg-gray-200 text-gray-500'
                              } ${active ? 'ring-4 ring-green-100' : ''}`}
                            >
                              {completed ? '✓' : idx + 1}
                            </div>
                            <span
                              className={`text-xs leading-tight ${
                                completed ? 'text-green-800 font-semibold' : 'text-gray-400'
                              }`}
                            >
                              {stage.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Courier & Tracking Info */}
                {showTracking && (order.courierName || order.trackingId) && (
                  <div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-100 text-sm flex flex-wrap gap-x-6 gap-y-1 text-blue-900">
                    {order.courierName && (
                      <span>
                        <span className="font-semibold">Courier:</span> {order.courierName}
                      </span>
                    )}
                    {order.trackingId && (
                      <span>
                        <span className="font-semibold">Tracking ID:</span>{' '}
                        <span className="font-mono font-semibold">{order.trackingId}</span>
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-2 border-t pt-3">
                  {order.items?.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-sm">
                      <span>{item.productName} × {item.quantityKg} kg</span>
                      <span className="font-semibold">₹{item.lineTotal}</span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between mt-4 pt-3 border-t font-bold text-green-700">
                  <span>Total</span>
                  <span>₹{order.totalAmount}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
