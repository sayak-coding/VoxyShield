/**
 * Axios API client.
 * Automatically attaches JWT, refreshes on 401, handles errors.
 */

import axios, { AxiosError } from 'axios'
import { useAuthStore } from '@/store/authStore'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
})

// ── Request interceptor: attach access token ──────────────────
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// ── Response interceptor: refresh token on 401 ───────────────
let isRefreshing = false
let failedQueue: Array<{ resolve: (v: string) => void; reject: (e: unknown) => void }> = []

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token!)))
  failedQueue = []
}

apiClient.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as typeof error.config & { _retry?: boolean }
    if (error.response?.status === 401 && !original?._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then((token) => {
          original!.headers!.Authorization = `Bearer ${token}`
          return apiClient(original!)
        })
      }
      original!._retry = true
      isRefreshing = true

      const refreshToken = useAuthStore.getState().refreshToken
      if (!refreshToken) {
        useAuthStore.getState().logout()
        return Promise.reject(error)
      }

      try {
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refreshToken })
        const { access_token, refresh_token: newRefresh } = data
        useAuthStore.getState().setTokens(access_token, newRefresh)
        processQueue(null, access_token)
        original!.headers!.Authorization = `Bearer ${access_token}`
        return apiClient(original!)
      } catch (refreshError) {
        processQueue(refreshError, null)
        useAuthStore.getState().logout()
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }
    return Promise.reject(error)
  }
)

// ── Typed API calls ───────────────────────────────────────────

export const authApi = {
  register: (data: { email: string; password: string; full_name?: string }) =>
    apiClient.post('/auth/register', data),
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),
  logout: (refreshToken: string) =>
    apiClient.post('/auth/logout', { refresh_token: refreshToken }),
  me: () => apiClient.get('/auth/me'),
}

export const detectApi = {
  uploadFile: (file: File, explain = false) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient.post(`/detect/upload?explain=${explain}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
    })
  },
  submitAsync: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient.post('/detect/async', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

export const historyApi = {
  list: (page = 1, pageSize = 20, label?: string) =>
    apiClient.get('/history', { params: { page, page_size: pageSize, label } }),
  stats: () => apiClient.get('/history/stats'),
  get: (id: string) => apiClient.get(`/history/${id}`),
  delete: (id: string) => apiClient.delete(`/history/${id}`),
  getAudioUrl: (id: string) => apiClient.get(`/history/${id}/audio-url`),
  // In your api/client file — add to historyApi:
  getAudioBlob: (url: string) =>
    apiClient.get<Blob>(url, { responseType: 'blob' }),

}

export const jobsApi = {
  status: (jobId: string) => apiClient.get(`/jobs/${jobId}`),
}

export const healthApi = {
  check: () => apiClient.get('/health'),
}
