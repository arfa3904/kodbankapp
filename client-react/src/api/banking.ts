import { api } from './client'
import type {
  BalanceInfo,
  Receiver,
  Transaction,
  TransferResult,
} from '../types'

export async function login(email: string, password: string): Promise<string> {
  const data = await api.post<{ Cname: string }>('/login', { email, password })
  return data.Cname
}

export async function register(
  Cname: string,
  email: string,
  Cpwd: string,
): Promise<void> {
  await api.post('/register', { Cname, email, Cpwd })
}

export async function checkBalance(): Promise<BalanceInfo> {
  const data = await api.get<{ balance: number; customer_name: string }>(
    '/check-balance',
  )
  return { balance: data.balance, customerName: data.customer_name }
}

export async function getReceivers(): Promise<Receiver[]> {
  const data = await api.get<{ receivers: Receiver[] }>('/receivers')
  return data.receivers ?? []
}

export async function getTransactions(): Promise<Transaction[]> {
  const data = await api.get<{ transactions: Transaction[] }>('/transactions')
  return data.transactions ?? []
}

export async function transfer(
  receiver_id: string,
  amount: number,
): Promise<TransferResult> {
  return api.post<TransferResult>('/transfer', { receiver_id, amount })
}
