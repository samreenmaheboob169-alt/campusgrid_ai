import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';

interface UserRow {
  user_id: number;
  name: string;
  email: string;
  role: string;
  language: 'en' | 'kn' | 'hi';
  is_active: number;
  assigned_rooms: Array<{ room_id: number; room_number: string }>;
}

interface RoomOption {
  room_id: number;
  room_number: string;
  building_name: string;
}

export const UsersPage: React.FC = () => {
  const { t } = useLanguage();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Estate / Maintenance Engineer');
  const [lang, setLang] = useState('en');
  const [selectedRooms, setSelectedRooms] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(() => {
    apiRequest<{ users: UserRow[]; roles: string[]; rooms: RoomOption[] }>('/api/users').then((res) => {
      setUsers(res.users);
      setRoles(res.roles);
      setRooms(res.rooms);
    });
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          language: lang,
          assigned_room_ids: selectedRooms,
        }),
      });
      setName('');
      setEmail('');
      setPassword('');
      setSelectedRooms([]);
      setFeedback('Staff user created with role & explicit language preference.');
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Failed to create user');
    }
  };

  const handleUpdateUser = async (userId: number, patch: Record<string, any>) => {
    await apiRequest(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    loadUsers();
  };

  const toggleRoom = (rid: number) => {
    setSelectedRooms((prev) => (prev.includes(rid) ? prev.filter((x) => x !== rid) : [...prev, rid]));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{t('users.title')}</h1>
        <p className="text-xs text-slate-500">{t('users.subtitle')}</p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      ) : null}

      {feedback ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-900">
          {feedback}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-teal-600" />
            Add Campus User
          </h2>
          <form onSubmit={handleCreate} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="password"
              required
              placeholder="Strong Password (8+ chars, Aa1!)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
              <option value="en">English (EN)</option>
              <option value="kn">ಕನ್ನಡ (KN)</option>
              <option value="hi">हिन्दी (HI)</option>
            </select>

            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-600">Assign Rooms / Stations:</div>
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-2">
                {rooms.map((rm) => (
                  <button
                    key={rm.room_id}
                    type="button"
                    onClick={() => toggleRoom(rm.room_id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                      selectedRooms.includes(rm.room_id)
                        ? 'bg-teal-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {rm.room_number}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white hover:bg-teal-700">
              Create Staff Account
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Campus User Directory &amp; Room Assignments</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                  <th className="pb-2 font-semibold">User</th>
                  <th className="pb-2 font-semibold">Role</th>
                  <th className="pb-2 font-semibold">Language</th>
                  <th className="pb-2 font-semibold">Assigned Rooms</th>
                  <th className="pb-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.user_id}>
                    <td className="py-2.5 pr-2">
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-2">
                      <select
                        value={u.role}
                        onChange={(e) => handleUpdateUser(u.user_id, { role: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                      >
                        {roles.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-2">
                      <select
                        value={u.language}
                        onChange={(e) => handleUpdateUser(u.user_id, { language: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="en">EN</option>
                        <option value="kn">ಕನ್ನಡ</option>
                        <option value="hi">हिन्दी</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-2">
                      <div className="flex flex-wrap gap-1">
                        {u.assigned_rooms.length > 0 ? (
                          u.assigned_rooms.map((ar) => (
                            <span key={ar.room_id} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
                              {ar.room_number}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-slate-400">Campus-wide</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateUser(u.user_id, { is_active: u.is_active ? 0 : 1 })}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
