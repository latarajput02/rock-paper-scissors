/**
 * PeerJS WebRTC P2P Networking for Rock Paper Scissors Arena
 * Host-authoritative: Host collects secret picks and broadcasts sanitized state.
 */

const ROOM_PREFIX = "rps-arena-room-";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(length = 6) {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function getInviteUrl(roomCode) {
  const base = window.location.href.split("?")[0].split("#")[0];
  return `${base}?room=${encodeURIComponent(roomCode)}`;
}

function isPeerAvailable() {
  return typeof window.Peer !== "undefined";
}

class OnlineManager {
  constructor(callbacks) {
    this.cb = callbacks;
    this.peer = null;
    this.isHost = false;
    this.roomCode = null;
    this.myPeerId = null;
    this.connections = new Map(); // peerId -> DataConnection (host only)
    this.hostConn = null; // DataConnection (guest only)
  }

  destroy() {
    this.connections.forEach((conn) => {
      try { conn.close(); } catch (_) {}
    });
    this.connections.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch (_) {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    this.isHost = false;
    this.roomCode = null;
    this.myPeerId = null;
  }

  createRoom(hostName) {
    if (!isPeerAvailable()) {
      this.cb.onError?.("Online service unavailable (check internet connection).");
      return;
    }
    this.destroy();
    this.isHost = true;
    const code = generateRoomCode();
    this.roomCode = code;

    const peer = new window.Peer(`${ROOM_PREFIX}${code}`, { debug: 1 });
    this.peer = peer;

    const createTimeout = setTimeout(() => {
      if (!this.myPeerId) {
        this.cb.onError?.("Room creation timed out. Check your internet connection and try again.");
        this.destroy();
      }
    }, 10000);

    peer.on("open", (id) => {
      clearTimeout(createTimeout);
      this.myPeerId = id;
      this.cb.onRoomCreated?.({ roomCode: code, peerId: id, hostName });
    });

    peer.on("connection", (conn) => {
      conn.on("open", () => {
        this.connections.set(conn.peer, conn);
      });

      conn.on("data", (msg) => {
        this.handleHostMessage(conn, msg);
      });

      conn.on("close", () => {
        this.connections.delete(conn.peer);
        this.cb.onGuestLeft?.(conn.peer);
      });

      conn.on("error", () => {
        this.connections.delete(conn.peer);
        this.cb.onGuestLeft?.(conn.peer);
      });
    });

    peer.on("error", (err) => {
      if (err.type === "unavailable-id") {
        this.createRoom(hostName);
        return;
      }
      this.cb.onError?.(`Connection error: ${err.message || err.type}`);
    });
  }

  joinRoom(roomCode, playerName) {
    if (!isPeerAvailable()) {
      this.cb.onError?.("Online service unavailable (check internet connection).");
      return;
    }
    this.destroy();
    this.isHost = false;
    const cleanCode = roomCode.trim().toUpperCase();
    this.roomCode = cleanCode;

    const peer = new window.Peer({ debug: 1 });
    this.peer = peer;

    peer.on("open", (id) => {
      this.myPeerId = id;
      const conn = peer.connect(`${ROOM_PREFIX}${cleanCode}`, { reliable: true });
      this.hostConn = conn;

      const timeout = setTimeout(() => {
        if (!conn.open) {
          this.cb.onError?.(`Could not find room "${cleanCode}". Check the code and try again.`);
          this.destroy();
        }
      }, 9000);

      conn.on("open", () => {
        clearTimeout(timeout);
        conn.send({
          type: "JOIN_REQUEST",
          name: playerName.trim() || "Friend",
          peerId: id,
        });
      });

      conn.on("data", (msg) => {
        this.handleGuestMessage(msg);
      });

      conn.on("close", () => {
        clearTimeout(timeout);
        this.cb.onDisconnect?.("Host disconnected from the room.");
      });

      conn.on("error", () => {
        clearTimeout(timeout);
        this.cb.onError?.("Lost connection to the room host.");
      });
    });

    peer.on("error", (err) => {
      if (err.type === "peer-unavailable") {
        this.cb.onError?.(`Room "${cleanCode}" not found or host is offline.`);
      } else {
        this.cb.onError?.(`Connection error: ${err.message || err.type}`);
      }
    });
  }

  handleHostMessage(conn, msg) {
    if (!msg || typeof msg !== "object") return;
    switch (msg.type) {
      case "JOIN_REQUEST":
        this.cb.onGuestJoinRequest?.({ peerId: conn.peer, name: msg.name, conn });
        break;
      case "PLAYER_UPDATE":
        this.cb.onGuestUpdate?.({ peerId: conn.peer, name: msg.name, color: msg.color });
        break;
      case "ACTION_PICK":
        this.cb.onRemotePick?.(conn.peer, msg.choice);
        break;
      case "REACTION":
        this.broadcast(msg);
        this.cb.onReaction?.(msg);
        break;
    }
  }

  handleGuestMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    switch (msg.type) {
      case "LOBBY_UPDATE":
        this.cb.onLobbyUpdate?.(msg.slots, msg.targetScore);
        break;
      case "GAME_START":
        this.cb.onGameStart?.(msg.state);
        break;
      case "STATE_UPDATE":
        this.cb.onStateUpdate?.(msg.state);
        break;
      case "REACTION":
        this.cb.onReaction?.(msg);
        break;
      case "ROOM_FULL":
        this.cb.onError?.("This room is already full.");
        this.destroy();
        break;
    }
  }

  broadcast(msg) {
    if (!this.isHost) return;
    this.connections.forEach((conn) => {
      if (conn.open) {
        conn.send(msg);
      }
    });
  }

  broadcastPerPeer(buildMsgForPeer) {
    if (!this.isHost) return;
    this.connections.forEach((conn, peerId) => {
      if (conn.open) {
        conn.send(buildMsgForPeer(peerId));
      }
    });
  }

  sendToHost(msg) {
    if (this.isHost || !this.hostConn || !this.hostConn.open) return;
    this.hostConn.send(msg);
  }
}
