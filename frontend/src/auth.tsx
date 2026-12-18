import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  familyName?: string | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string, familyName?: string) => Promise<void>;
  updateProfile: (name: string, familyName?: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_API_URL = (import.meta.env.VITE_AUTH_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://127.0.0.1:8001';
const TOKEN_KEY = 'andaaz_se_auth_token';

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body.detail === 'string') return body.detail;
  } catch {
    // Keep the default network-facing message below.
  }
  return 'The server could not complete your request.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!token) {
      setLoading(false);
      return;
    }
    fetch(`${AUTH_API_URL}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response));
        return response.json();
      })
      .then((body) => {
        if (active) setUser(body.user);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  async function saveSession(response: Response) {
    if (!response.ok) throw new Error(await readError(response));
    const body = await response.json();
    localStorage.setItem(TOKEN_KEY, body.token);
    setToken(body.token);
    setUser(body.user);
  }

  async function login(email: string, password: string) {
    let response: Response;
    try {
      response = await fetch(`${AUTH_API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      throw new Error('Cannot reach the authentication server. Please start it and try again.');
    }
    await saveSession(response);
  }

  async function signup(name: string, email: string, password: string, familyName?: string) {
    let response: Response;
    try {
      response = await fetch(`${AUTH_API_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, family_name: familyName || null }),
      });
    } catch {
      throw new Error('Cannot reach the authentication server. Please start it and try again.');
    }
    await saveSession(response);
  }

  async function updateProfile(name: string, familyName?: string): Promise<AuthUser> {
    if (!token) throw new Error('You must be signed in to update your profile.');
    let response: Response;
    try {
      response = await fetch(`${AUTH_API_URL}/auth/me`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name, family_name: familyName?.trim() || null }),
      });
    } catch {
      throw new Error('Cannot reach the authentication server. Please start it and try again.');
    }
    if (!response.ok) throw new Error(await readError(response));
    const body = await response.json();
    setUser(body.user);
    return body.user as AuthUser;
  }

  async function logout() {
    if (token) {
      try {
        await fetch(`${AUTH_API_URL}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Local logout is always completed even if the auth server is unreachable.
      }
    }
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, signup, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
