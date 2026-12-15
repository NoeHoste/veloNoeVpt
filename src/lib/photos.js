// Photos des repas : compressées puis gardées sur l'appareil (IndexedDB, trop lourdes pour le localStorage)
const DB = 'velonoevpt-photos', STORE = 'photos'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx(mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = fn(t.objectStore(STORE))
    t.oncomplete = () => { db.close(); resolve(req?.result) }
    t.onerror = () => { db.close(); reject(t.error) }
  })
}

// Redimensionne (côté max 1024 px) et recompresse en JPEG : ~100–200 Ko par photo
export async function compressImage(file, max = 1024, quality = 0.75) {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k)
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close?.()
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality))
  const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1]
  return { blob, base64 }
}

export const savePhoto = async (blob) => {
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  await tx('readwrite', (s) => s.put(blob, id))
  return id
}
export const getPhoto = (id) => tx('readonly', (s) => s.get(id))
export const deletePhoto = (id) => tx('readwrite', (s) => s.delete(id)).catch(() => {})
