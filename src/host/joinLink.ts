const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]']

/** Where phones join a room: the QR code's link, and the address to type by hand. */
export function joinLink(code: string): { joinUrl: string; displayUrl: string; isLocalhost: boolean } {
  const { origin, pathname, host, hostname } = window.location
  return {
    joinUrl: `${origin}${pathname}#/play?room=${code}`,
    displayUrl: `${host}${pathname}`.replace(/\/$/, ''),
    isLocalhost: LOCAL_HOSTNAMES.includes(hostname),
  }
}
