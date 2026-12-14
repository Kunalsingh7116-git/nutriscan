import api from './api';

export async function uploadPhoto(blob, kind, signal) {
  const { data } = await api.post('/meal-photos/presign', {
    kind, size: blob.size, type: blob.type,
  }, { signal });
  // Use the browser directly. The API client would forward our Bearer token to R2.
  const response = await fetch(data.url, {
    method: 'PUT', body: blob, headers: data.headers, credentials: 'omit',
    redirect: 'error', referrerPolicy: 'no-referrer', signal,
  });
  if (!response.ok) throw new Error('Photo upload failed');
  return data.key;
}

export async function prepareAvatar(avatar) {
  if (!avatar?.startsWith('data:image/jpeg;base64,')) return avatar;
  const bytes = Uint8Array.from(atob(avatar.split(',')[1]), char => char.charCodeAt(0));
  return uploadPhoto(new Blob([bytes], { type: 'image/jpeg' }), 'avatars');
}

export async function mealBlob(id, signal) {
  const path = '/meal-photos/' + encodeURIComponent(id) + '?url=1';
  const { data } = await api.get(path, { responseType: 'blob', signal });
  if (!data.type.startsWith('application/json')) return data; // Legacy MongoDB image
  const { url } = JSON.parse(await data.text());
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Photo unavailable');
  return response.blob();
}
