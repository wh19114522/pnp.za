const USERS = 'pnp.users.v1';
const SESSION = 'pnp.session.v1';

function readUsers() {
  try {
    const v = JSON.parse(localStorage.getItem(USERS) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeUsers(list) {
  try { localStorage.setItem(USERS, JSON.stringify(list)); } catch {}
}

/* 预置老账户：原站老用户直接登录用 */
const SEED = {
  name: 'Thandi Mokoena',
  email: 'thandi@example.co.za',
  phone: '082 123 4567',
  password: 'smartshopper',
  joined: '2019-04-11',
};

function seed() {
  const users = readUsers();
  if (!users.some((u) => u.email === SEED.email)) {
    users.push(SEED);
    writeUsers(users);
  }
}
seed();

export const auth = {
  current() {
    try {
      const raw = localStorage.getItem(SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  isLoggedIn() {
    return !!auth.current();
  },
  /** 不校验密码：老用户/任意输入都直接登录成功（按需求） */
  login(email, password) {
    const mail = String(email || '').trim().toLowerCase();
    if (!mail) return { ok: false, message: 'Please enter your email address.' };
    const users = readUsers();
    const found = users.find((u) => u.email.toLowerCase() === mail);
    const user = found || {
      name: mail.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
      email: mail,
      phone: '',
      joined: new Date().toISOString().slice(0, 10),
      created: true,
    };
    if (!found) {
      users.push({ ...user, password: password || '' });
      writeUsers(users);
    }
    const session = { name: user.name, email: user.email, phone: user.phone || '', joined: user.joined };
    try { localStorage.setItem(SESSION, JSON.stringify(session)); } catch {}
    document.dispatchEvent(new CustomEvent('auth:change', { detail: session }));
    return { ok: true, user: session, isNew: !found };
  },
  register({ name, email, phone, password }) {
    const mail = String(email || '').trim().toLowerCase();
    if (!name || !mail) return { ok: false, message: 'Name and email are required.' };
    if (!/^\S+@\S+\.\S+$/.test(mail)) return { ok: false, message: 'Please enter a valid email address.' };
    const users = readUsers();
    if (users.some((u) => u.email.toLowerCase() === mail)) {
      return auth.login(mail, password);
    }
    const user = {
      name: String(name).trim(),
      email: mail,
      phone: String(phone || '').trim(),
      password: password || '',
      joined: new Date().toISOString().slice(0, 10),
    };
    users.push(user);
    writeUsers(users);
    try {
      localStorage.setItem(SESSION, JSON.stringify({ name: user.name, email: user.email, phone: user.phone, joined: user.joined }));
    } catch {}
    document.dispatchEvent(new CustomEvent('auth:change', { detail: user }));
    return { ok: true, user, isNew: true };
  },
  logout() {
    try { localStorage.removeItem(SESSION); } catch {}
    document.dispatchEvent(new CustomEvent('auth:change', { detail: null }));
  },
};

/* 订单记录（本站本地） */
const ORDERS = 'pnp.orders.v1';

export function saveOrder(order) {
  try {
    const list = JSON.parse(localStorage.getItem(ORDERS) || '[]');
    list.unshift(order);
    localStorage.setItem(ORDERS, JSON.stringify(list.slice(0, 50)));
  } catch {}
}

export function getOrder(number) {
  try {
    const list = JSON.parse(localStorage.getItem(ORDERS) || '[]');
    return list.find((o) => o.order_number === number) || null;
  } catch {
    return null;
  }
}

export function listOrders() {
  try {
    return JSON.parse(localStorage.getItem(ORDERS) || '[]');
  } catch {
    return [];
  }
}
