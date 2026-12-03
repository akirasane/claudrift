import { create } from 'zustand'

/** Which sub-agent's activity is open in the modal (one at a time, any chat). */
interface AgentModalState {
  open?: { convId: string; toolUseId: string }
  show: (convId: string, toolUseId: string) => void
  close: () => void
}

export const useAgentModal = create<AgentModalState>((set) => ({
  show: (convId, toolUseId) => set({ open: { convId, toolUseId } }),
  close: () => set({ open: undefined })
}))
