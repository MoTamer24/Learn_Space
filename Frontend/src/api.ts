export const API_BASE: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:5080/api';

const TOKEN_KEY = 'learnspace.accessToken';
const USER_KEY = 'learnspace.user';

export type Role = 'Student' | 'Teacher';

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  studentCode?: string;
  teacherProfileComplete?: boolean;
  [key: string]: unknown;
}

// DTOs from the backend are intentionally loosely typed where the contract
// does not pin every field (dashboards, grades, attempts).
export type Dto = Record<string, any>;

// --- Phase 3 RAG DTOs (exact backend shapes, camelCase, enums as strings) ---

export type IndexingStatus = 'None' | 'Pending' | 'Indexing' | 'Ready' | 'Failed';

export type AutoPoolStatus = 'None' | 'Generating' | 'Ready' | 'Failed';

export interface LectureIndexing {
  lectureId: string;
  status: IndexingStatus;
  error: string | null;
  chunkCount: number;
  readyChunkCount: number;
  autoPoolStatus: AutoPoolStatus;
  autoPoolError: string | null;
  poolQuestionCount: number;
}

export interface ChatCitation {
  chunkId: string;
  lectureId: string;
  lectureTitle: string;
  startSeconds: number;
  endSeconds: number;
}

export interface CourseChatMessage {
  id: string;
  role: 'Student' | 'Assistant';
  text: string;
  citations: ChatCitation[];
  createdAt: string;
}

export interface CourseChatResponse {
  question: CourseChatMessage;
  answer: CourseChatMessage;
}

export type DraftQuestionStatus = 'Draft' | 'Approved' | 'Rejected';

export interface DraftQuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
  sortOrder: number;
}

export interface DraftQuestion {
  id: string;
  courseId: string;
  lectureId: string | null;
  topicId: string | null;
  suggestedTopic: string | null;
  prompt: string;
  explanation: string | null;
  points: number;
  source: 'Ai';
  status: DraftQuestionStatus;
  sourceStartSeconds: number | null;
  sourceEndSeconds: number | null;
  options: DraftQuestionOption[];
  createdAt: string;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}
export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}
export function setStoredUser(user: User | null) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function friendlyError(message: string, status: number): string {
  const text = String(message ?? '').trim();
  if (/could not be converted|JSON value|BytePositionInLine|LearnSpace\.Api\./i.test(text)) {
    return 'Some fields could not be saved. Check the form values and try again.';
  }
  if (/^The request field is required\.?$/i.test(text)) return 'Please complete the required fields and try again.';
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return text && !/forbidden/i.test(text) ? text : 'You do not have permission to do that.';
  if (status === 404) return text && !/not found/i.test(text) ? text : 'We could not find what you were looking for.';
  if (status >= 500) return 'Something went wrong on the server. Please try again in a moment.';
  return text || 'Something went wrong. Please try again.';
}

async function parseError(res: Response): Promise<ApiError> {
  let message = '';
  try {
    const body = await res.json();
    if (body.errors && typeof body.errors === 'object') {
      const parts = Object.values(body.errors).flat().filter(Boolean).map(String);
      if (parts.length) message = parts.join(' ');
    }
    message = message || body.detail || body.title || body.message || '';
  } catch {
    /* keep friendly fallback below */
  }
  return new ApiError(res.status, friendlyError(message, res.status));
}

async function fetchApi(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new ApiError(0, 'Could not reach the LearnSpace server. Check that the backend is running, then try again.');
  }
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders(), ...(options.headers as Record<string, string> | undefined) };
  let body = options.body;
  if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetchApi(`${API_BASE}${path}`, { ...options, headers, body: body as BodyInit | undefined });
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const get = <T = any>(path: string) => api<T>(path);
export const post = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: body as BodyInit });
export const put = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'PUT', body: body as BodyInit });
/**
 * DELETE helper. Teacher delete endpoints require the account password in
 * the X-Confirm-Password header; it is sent once and never stored.
 */
export const del = <T = any>(path: string, confirmPassword?: string) =>
  api<T>(path, {
    method: 'DELETE',
    headers: confirmPassword ? { 'X-Confirm-Password': confirmPassword } : undefined,
  });

export function upload<T = any>(path: string, form: FormData, method = 'POST'): Promise<T> {
  return api<T>(path, { method, body: form });
}

/** Fetch a binary endpoint with auth and return an object URL (caller revokes). */
export async function fetchBlob(path: string): Promise<Blob> {
  const res = await fetchApi(`${API_BASE}${path}`, { headers: authHeaders() });
  if (!res.ok) throw await parseError(res);
  return res.blob();
}

export async function fetchObjectUrl(path: string): Promise<string> {
  return URL.createObjectURL(await fetchBlob(path));
}

/** Download a binary endpoint with auth, using the server filename when present. */
export async function downloadFile(path: string, fallbackName = 'download'): Promise<void> {
  const res = await fetchApi(`${API_BASE}${path}`, { headers: authHeaders() });
  if (!res.ok) throw await parseError(res);
  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Resolve a possibly-relative URL returned by the API (coverUrl, logoUrl...). */
export function resolveUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const origin = API_BASE.replace(/\/api$/, '');
  return url.startsWith('/') ? `${origin}${url}` : `${API_BASE}/${url}`;
}

export function query(params: Record<string, string | undefined | null>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return '';
  return `?${entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`).join('&')}`;
}
