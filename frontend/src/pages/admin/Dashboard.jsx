import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useSeason } from '../../context/SeasonContext';
import Loader from '../../components/common/Loader';
import { CURRENCY_SYMBOL } from '../../constants';

const STATUS_COLORS = {
  CONFIRMED: 'bg-yellow-100 text-yellow-800',
  SHIPPED: 'bg-purple-100 text-purple-800',
  OUT_FOR_DELIVERY: 'bg-indigo-100 text-indigo-800',
  DELIVERED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

const STATUS_BAR_COLORS = {
  CONFIRMED: 'bg-yellow-400',
  SHIPPED: 'bg-purple-500',
  OUT_FOR_DELIVERY: 'bg-indigo-500',
  DELIVERED: 'bg-green-600',
  CANCELLED: 'bg-red-500',
};

const STATUS_ICONS = {
  CONFIRMED: '📋', SHIPPED: '🚚', OUT_FOR_DELIVERY: '🏍️', DELIVERED: '✅', CANCELLED: '❌',
};

const todayStr = () => new Date().toISOString().split('T')[0];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState(todayStr());
  const [toDate, setToDate] = useState(todayStr());
  const [rangeLoading, setRangeLoading] = useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);
  const { seasonActive } = useSeason();

  useEffect(() => {
    Promise.allSettled([
      api.get('/admin/dashboard'),
      api.get('/admin/orders'),
    ])
      .then(([dashRes, ordersRes]) => {
        if (dashRes.status === 'fulfilled') setData(dashRes.value.data);
        else setData(null);
        if (ordersRes.status === 'fulfilled') setOrders(ordersRes.value.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleRangeSearch = async () => {
    setRangeLoading(true);
    try {
      const { data: d } = await api.get(`/admin/dashboard/range?from=${fromDate}&to=${toDate}`);
      setData(d);
    } catch {
      // keep existing data
    } finally {
      setRangeLoading(false);
    }
  };

  const setQuickRange = (days) => {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - days);
    setFromDate(from.toISOString().split('T')[0]);
    setToDate(to.toISOString().split('T')[0]);
  };

  if (loading) return <Loader />;
  if (!data) return <p className="text-center py-10 text-red-500">Failed to load dashboard</p>;

  const summaryCards = [
    { label: "Today's Orders", value: data.todayOrderCount || 0, icon: '📋', color: 'bg-orange-100 text-orange-800' },
    { label: "Today's Revenue", value: `${CURRENCY_SYMBOL}${data.todayRevenue || 0}`, icon: '💰', color: 'bg-green-100 text-green-800' },
    { label: 'Awaiting Dispatch', value: data.pendingOrders || 0, icon: '⏳', color: 'bg-red-100 text-red-800' },
    { label: 'Total Products', value: data.totalProducts || 0, icon: '🥭', color: 'bg-yellow-100 text-yellow-800' },
    { label: 'Total Users', value: data.totalUsers || 0, icon: '👥', color: 'bg-purple-100 text-purple-800' },
  ];

  const isRangeToday = fromDate === todayStr() && toDate === todayStr();

  // Compute overall Orders by Status & Top Varieties from orders
  const overallStatusCounts = orders.reduce((acc, o) => {
    if (o.status) acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});
  const totalOrderCount = orders.length;

  const varietyStats = Object.values(
    orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((acc, o) => {
        (o.items || []).forEach((item) => {
          const name = item.productName || 'Unknown';
          if (!acc[name]) acc[name] = { name, kg: 0, revenue: 0 };
          acc[name].kg += Number(item.quantityKg || 0);
          acc[name].revenue += Number(item.lineTotal || 0);
        });
        return acc;
      }, {})
  )
    .sort((a, b) => b.kg - a.kg)
    .slice(0, 5);
  const maxVarietyKg = varietyStats.length > 0 ? varietyStats[0].kg : 1;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-3xl font-bold text-green-800">📊 Dashboard</h1>
        {seasonActive !== null && (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold border ${
              seasonActive
                ? 'bg-green-100 text-green-800 border-green-200'
                : 'bg-red-100 text-red-800 border-red-200'
            }`}
          >
            {seasonActive ? '🟢 Season ON' : '🔴 Season OFF'}
          </span>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4 mb-8">
        {summaryCards.map((c) => (
          <div key={c.label} className={`${c.color} rounded-xl p-3 sm:p-5 shadow-sm`}>
            <div className="flex items-center justify-between gap-1">
              <div className="min-w-0">
                <p className="text-xs font-medium opacity-80 truncate">{c.label}</p>
                <p className="text-xl sm:text-2xl font-bold mt-1 truncate">{c.value}</p>
              </div>
              <span className="text-2xl sm:text-3xl shrink-0">{c.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Visual Breakdown Charts: Orders by Status & Top Varieties */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Orders by Status */}
        <div className="bg-white rounded-xl shadow p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-green-800">📦 Orders by Status</h2>
            <span className="text-xs text-gray-500 font-medium">{totalOrderCount} total</span>
          </div>
          {totalOrderCount === 0 ? (
            <p className="text-gray-400 text-sm text-center py-8">No orders yet</p>
          ) : (
            <div className="space-y-3">
              {Object.entries(overallStatusCounts).map(([status, count]) => {
                const pct = Math.round((count / totalOrderCount) * 100);
                return (
                  <div key={status}>
                    <div className="flex justify-between items-center text-sm mb-1">
                      <span className="font-medium text-gray-700">
                        {STATUS_ICONS[status] || '📦'} {status.replace(/_/g, ' ')}
                      </span>
                      <span className="font-semibold text-gray-800">
                        {count} <span className="text-gray-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                      <div
                        className={`h-3 rounded-full transition-all duration-500 ${STATUS_BAR_COLORS[status] || 'bg-gray-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Varieties */}
        <div className="bg-white rounded-xl shadow p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-green-800">🥭 Top Varieties</h2>
            <span className="text-xs text-gray-500 font-medium">By volume sold</span>
          </div>
          {varietyStats.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-8">No variety sales data yet</p>
          ) : (
            <div className="space-y-3">
              {varietyStats.map((v, idx) => {
                const pct = Math.max(4, Math.round((v.kg / maxVarietyKg) * 100));
                return (
                  <div key={v.name}>
                    <div className="flex justify-between items-center text-sm mb-1 gap-2">
                      <span className="font-medium text-gray-700 truncate">
                        {idx + 1}. {v.name}
                      </span>
                      <span className="font-semibold text-green-800 shrink-0">
                        {v.kg} kg · {CURRENCY_SYMBOL}{v.revenue.toFixed(0)}
                      </span>
                    </div>
                    <div className="w-full bg-yellow-100 rounded-full h-3 overflow-hidden">
                      <div
                        className="h-3 rounded-full bg-gradient-to-r from-yellow-400 to-green-600 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Date Range Analysis — Accordion */}
      <div className="bg-white rounded-xl shadow mb-6">
        <button onClick={() => setRangeOpen(!rangeOpen)}
          className="w-full flex items-center justify-between p-5 text-left hover:bg-gray-50 transition rounded-xl">
          <h2 className="text-lg font-semibold text-green-800">📅 Date Range Analysis</h2>
          <span className={`text-green-700 text-xl transition-transform ${rangeOpen ? 'rotate-180' : ''}`}>▼</span>
        </button>

        {rangeOpen && (
          <div className="px-6 pb-6">
            {/* Quick Range Buttons */}
            <div className="flex flex-wrap gap-2 mb-4">
              {[
                { label: 'Today', days: 0 },
                { label: 'Last 7 Days', days: 7 },
                { label: 'Last 30 Days', days: 30 },
                { label: 'Last 90 Days', days: 90 },
              ].map((q) => (
                <button key={q.label}
                  onClick={() => {
                    if (q.days === 0) { setFromDate(todayStr()); setToDate(todayStr()); }
                    else setQuickRange(q.days);
                  }}
                  className="px-3 py-1.5 text-sm font-medium bg-green-50 text-green-700 rounded-lg hover:bg-green-100 border border-green-200 transition">
                  {q.label}
                </button>
              ))}
            </div>

            {/* Date Inputs */}
            <div className="flex flex-wrap items-end gap-3 mb-6">
              <div>
                <label className="block text-xs text-gray-500 mb-1">From</label>
                <input type="date" value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  max={toDate}
                  className="px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">To</label>
                <input type="date" value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  min={fromDate}
                  className="px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500" />
              </div>
              <button onClick={handleRangeSearch} disabled={rangeLoading}
                className="px-4 py-2 bg-green-700 text-white rounded-lg text-sm font-semibold hover:bg-green-800 transition disabled:opacity-50">
                {rangeLoading ? '⏳ Loading...' : '🔍 Search'}
              </button>
            </div>

            {/* Range Results */}
            {(data.rangeOrderCount !== undefined) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Range Summary */}
                <div className="bg-gray-50 rounded-lg p-5">
                  <h3 className="text-base font-semibold text-green-800 mb-3">
                    {isRangeToday ? "📋 Today's Summary" : `📋 ${fromDate} to ${toDate}`}
                  </h3>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                      <span className="text-gray-700 font-medium">Total Orders</span>
                      <span className="text-2xl font-bold text-blue-800">{data.rangeOrderCount}</span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
                      <span className="text-gray-700 font-medium">Total Revenue</span>
                      <span className="text-2xl font-bold text-green-800">{CURRENCY_SYMBOL}{data.rangeRevenue || 0}</span>
                    </div>
                    {data.rangeOrderCount > 0 && (
                      <div className="flex justify-between items-center p-3 bg-amber-50 rounded-lg">
                        <span className="text-gray-700 font-medium">Avg. Order Value</span>
                        <span className="text-2xl font-bold text-amber-800">
                          {CURRENCY_SYMBOL}{(parseFloat(data.rangeRevenue || 0) / data.rangeOrderCount).toFixed(0)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Status Breakdown */}
                <div className="bg-gray-50 rounded-lg p-5">
                  <h3 className="text-base font-semibold text-green-800 mb-3">📊 Status Breakdown</h3>
                  {data.statusBreakdown && Object.keys(data.statusBreakdown).length > 0 ? (
                    <div className="space-y-3">
                      {Object.entries(data.statusBreakdown).map(([status, count]) => {
                        const pct = Math.round((count / data.rangeOrderCount) * 100);
                        return (
                          <div key={status}>
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-sm font-medium text-gray-700">
                                {STATUS_ICONS[status] || '📦'} {status.replace(/_/g, ' ')}
                              </span>
                              <span className="text-sm font-bold">{count} ({pct}%)</span>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-3">
                              <div className={`h-3 rounded-full ${STATUS_COLORS[status]?.split(' ')[0] || 'bg-gray-300'}`}
                                style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-gray-500 text-center py-6">No orders in this period</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
