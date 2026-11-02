export type UploadStatus = "idle" | "uploading" | "done" | "error"

export interface UploadState {
  status: UploadStatus
  progress: number
  error: string | null
  assetId: string | null
  previewUrl: string | null
  fileName: string | null
}

export const initialUploadState: UploadState = {
  status: "idle",
  progress: 0,
  error: null,
  assetId: null,
  previewUrl: null,
  fileName: null,
}

export type UploadAction =
  | { type: "start"; fileName: string }
  | { type: "progress"; progress: number }
  | { type: "done"; assetId: string; previewUrl: string }
  | { type: "fail"; error: string }
  | { type: "reset" }

export function uploadReducer(
  state: UploadState,
  action: UploadAction,
): UploadState {
  switch (action.type) {
    case "start":
      return {
        ...initialUploadState,
        status: "uploading",
        fileName: action.fileName,
      }
    case "progress":
      if (state.status !== "uploading") return state
      return {
        ...state,
        progress: Math.min(100, Math.max(0, action.progress)),
      }
    case "done":
      return {
        ...state,
        status: "done",
        progress: 100,
        error: null,
        assetId: action.assetId,
        previewUrl: action.previewUrl,
      }
    case "fail":
      return {
        ...state,
        status: "error",
        error: action.error,
        assetId: null,
        previewUrl: null,
      }
    case "reset":
      return initialUploadState
    default:
      return state
  }
}

export function isUploadBusy(state: UploadState): boolean {
  return state.status === "uploading"
}

export function isAnyUploadBusy(...states: UploadState[]): boolean {
  return states.some(isUploadBusy)
}
