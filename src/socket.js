import { io } from "socket.io-client";

export function createSocket() {
  const devUrl =
    import.meta.env.VITE_SOCKET_URL ||
    `${window.location.protocol}//${window.location.hostname || "localhost"}:3000`;
  const url = import.meta.env.DEV ? devUrl : undefined;
  return io(url, {
    transports: ["websocket", "polling"],
    autoConnect: false,
  });
}
