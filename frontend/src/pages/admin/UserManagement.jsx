import { useState, useEffect } from 'react';
import api from '../../services/api';
import Loader from '../../components/common/Loader';

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    api.get('/admin/users')
      .then(({ data }) => setUsers(data || []))
      .catch(() => setFeedback({ type: 'error', text: 'Failed to load users.' }))
      .finally(() => setLoading(false));
  }, []);

  const handleAction = async (userId, action) => {
    setUpdatingId(userId);
    setFeedback(null);
    try {
      await api.put(`/admin/users/${userId}/${action}`);
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          if (action === 'promote') return { ...u, role: 'ROLE_ADMIN' };
          if (action === 'deactivate') return { ...u, active: false };
          if (action === 'activate') return { ...u, active: true };
          return u;
        })
      );
      const messages = {
        promote: 'User promoted to Admin.',
        deactivate: 'User deactivated.',
        activate: 'User activated.',
      };
      setFeedback({ type: 'success', text: messages[action] });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || `Failed to ${action} user.`,
      });
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) return <Loader />;

  const renderActions = (u) => {
    const isBusy = updatingId === u.id;
    const isActive = u.active !== false;
    return (
      <div className="flex flex-wrap gap-2">
        {u.role !== 'ROLE_ADMIN' && isActive && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleAction(u.id, 'promote')}
            className="px-2.5 py-1 rounded text-xs font-semibold bg-purple-100 text-purple-800 hover:bg-purple-200 transition disabled:opacity-50"
          >
            {isBusy ? 'Working...' : 'Promote to Admin'}
          </button>
        )}
        {isActive ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleAction(u.id, 'deactivate')}
            className="px-2.5 py-1 rounded text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 transition disabled:opacity-50"
          >
            {isBusy ? 'Working...' : 'Deactivate'}
          </button>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleAction(u.id, 'activate')}
            className="px-2.5 py-1 rounded text-xs font-semibold bg-green-100 text-green-800 hover:bg-green-200 transition disabled:opacity-50"
          >
            {isBusy ? 'Working...' : 'Activate'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div>
      <h1 className="text-3xl font-bold text-green-800 mb-6">Users</h1>

      {feedback && (
        <div
          className={`mb-4 px-4 py-3 rounded-lg flex items-center justify-between text-sm font-medium ${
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

      {/* Mobile Card View */}
      <div className="md:hidden space-y-3">
        {users.map((u) => {
          const isActive = u.active !== false;
          return (
            <div key={u.id} className="bg-white rounded-lg shadow p-4">
              <div className="flex justify-between items-start mb-2 gap-2">
                <h3 className="font-bold text-gray-800">{u.name}</h3>
                <div className="flex gap-1.5 shrink-0">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    u.role === 'ROLE_ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {u.role === 'ROLE_ADMIN' ? 'Admin' : 'User'}
                  </span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                  }`}>
                    {isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
              <div className="space-y-1 text-sm text-gray-600 mb-3">
                <p>📞 {u.phone || '—'}</p>
                <p>📧 {u.email || '—'}</p>
                <p className="text-gray-400 text-xs">
                  Joined: {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}
                </p>
              </div>
              <div className="pt-2 border-t border-gray-100">
                {renderActions(u)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-green-50">
            <tr>
              <th className="text-left p-3">ID</th>
              <th className="text-left p-3">Name</th>
              <th className="text-left p-3">Phone</th>
              <th className="text-left p-3">Email</th>
              <th className="text-left p-3">Role</th>
              <th className="text-left p-3">Status</th>
              <th className="text-left p-3">Joined</th>
              <th className="text-left p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isActive = u.active !== false;
              return (
                <tr key={u.id} className="border-t hover:bg-gray-50">
                  <td className="p-3">{u.id}</td>
                  <td className="p-3 font-medium">{u.name}</td>
                  <td className="p-3">{u.phone || '—'}</td>
                  <td className="p-3 text-gray-500">{u.email || '—'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      u.role === 'ROLE_ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {u.role === 'ROLE_ADMIN' ? 'Admin' : 'User'}
                    </span>
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                    }`}>
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-3 text-gray-500">
                    {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}
                  </td>
                  <td className="p-3">{renderActions(u)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
