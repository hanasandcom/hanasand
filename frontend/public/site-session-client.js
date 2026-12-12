try {
  const key = 'hanasand.site-session-started-at.v1'
  if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, String(Date.now()))
} catch {
  // Browser privacy settings can disable session storage.
}
