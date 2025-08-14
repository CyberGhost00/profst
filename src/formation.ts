import { room, players, PlayerAugmented, toAug } from "../index";
import { sendMessage } from "./message";
import * as fs from "fs";

// Formation system types
interface Castle {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  team: 1 | 2; // RED = 1, BLUE = 2
  avatar: string;
  mevki: string; // Position name like "Kaleci", "Defans" etc.
}

interface FormationState {
  isActive: boolean;
  playersInCastles: Map<number, number>; // playerId -> castleId
  selectedCastles: Set<number>; // castleIds that are occupied
  requiredPlayerCount: number; // How many players needed per team
}

// Formation castles configuration
const CASTLES: Castle[] = [
  // RED TEAM (Team 1)
  { id: 0, x1: -150, y1: 148, x2: -135, y2: 164, team: 1, avatar: "🥅", mevki: "Kaleci" },
  { id: 1, x1: -175, y1: 55, x2: -155, y2: 70, team: 1, avatar: "🛡️", mevki: "Defans" },
  { id: 2, x1: -130, y1: -10, x2: -108, y2: 10, team: 1, avatar: "🛡️", mevki: "Defans" },
  { id: 3, x1: -197, y1: -70, x2: -177, y2: -55, team: 1, avatar: "⚽", mevki: "Orta Saha" },
  { id: 4, x1: -110, y1: -98, x2: -90, y2: -83, team: 1, avatar: "⚽", mevki: "Orta Saha" },
  { id: 5, x1: -158, y1: -166, x2: -138, y2: -146, team: 1, avatar: "⚡", mevki: "Forvet" },

  // BLUE TEAM (Team 2)
  { id: 6, x1: 138, y1: 142, x2: 152, y2: 165, team: 2, avatar: "🥅", mevki: "Kaleci" },
  { id: 7, x1: 120, y1: 55, x2: 145, y2: 80, team: 2, avatar: "🛡️", mevki: "Defans" },
  { id: 8, x1: 168, y1: -7, x2: 195, y2: 35, team: 2, avatar: "🛡️", mevki: "Defans" },
  { id: 9, x1: 98, y1: -75, x2: 125, y2: -50, team: 2, avatar: "⚽", mevki: "Orta Saha" },
  { id: 10, x1: 180, y1: -100, x2: 204, y2: -75, team: 2, avatar: "⚽", mevki: "Orta Saha" },
  { id: 11, x1: 140, y1: -160, x2: 165, y2: -135, team: 2, avatar: "⚡", mevki: "Forvet" }
];

// Formation state
let formationState: FormationState = {
  isActive: false,
  playersInCastles: new Map(),
  selectedCastles: new Set(),
  requiredPlayerCount: 3 // Minimum 3 players per team to start
};

// Formation timeout for auto-start
let formationTimeout: NodeJS.Timeout | null = null;
const FORMATION_TIMEOUT = 45000; // 45 seconds

// Helper functions
const getCastleCenter = (castle: Castle) => ({
  x: (castle.x1 + castle.x2) / 2,
  y: (castle.y1 + castle.y2) / 2
});

const getDistance = (pos1: { x: number; y: number }, pos2: { x: number; y: number }): number => {
  return Math.sqrt(Math.pow(pos1.x - pos2.x, 2) + Math.pow(pos1.y - pos2.y, 2));
};

const isPlayerInCastle = (playerPos: { x: number; y: number }, castle: Castle): boolean => {
  const castleCenter = getCastleCenter(castle);
  return getDistance(playerPos, castleCenter) <= 20; // 20 unit radius for collision
};

const getTeamPlayers = (team: 1 | 2): PlayerAugmented[] => {
  return players.filter(p => p.team === team && !p.afk);
};

const getSpectatorPlayers = (): PlayerAugmented[] => {
  return players.filter(p => p.team === 0 && !p.afk);
};

// Load formation map
const loadFormationMap = (): void => {
  try {
    const formationStadium = fs.readFileSync("./maps/dizilim.hbs", {
      encoding: "utf8",
      flag: "r",
    });
    room.setCustomStadium(formationStadium);
    console.log("[FORMATION] Formation map loaded successfully");
  } catch (error) {
    console.error("[FORMATION] Error loading formation map:", error);
    // Fallback to a simple formation map code if file doesn't exist
    room.setCustomStadium(""); // You can put your map code here
  }
};

// Load normal game map (RS5)
const loadGameMap = (): void => {
  try {
    const rsStadium = fs.readFileSync("./maps/rs5.hbs", {
      encoding: "utf8",
      flag: "r",
    });
    room.setCustomStadium(rsStadium);
    console.log("[FORMATION] RS5 game map loaded successfully");
  } catch (error) {
    console.error("[FORMATION] Error loading RS5 map:", error);
  }
};

// Start formation selection
export const startFormation = (): void => {
  if (formationState.isActive) {
    console.log("[FORMATION] Formation already active, ignoring start request");
    return;
  }

  const redPlayers = getTeamPlayers(1);
  const bluePlayers = getTeamPlayers(2);

  // Check if we have enough players
  if (redPlayers.length === 0 || bluePlayers.length === 0) {
    console.log("[FORMATION] Not enough players for formation");
    return;
  }

  console.log(`[FORMATION] Starting formation - Red: ${redPlayers.length}, Blue: ${bluePlayers.length}`);

  // Set required player count based on current team sizes
  const minTeamSize = Math.min(redPlayers.length, bluePlayers.length);
  formationState.requiredPlayerCount = Math.min(minTeamSize, 6); // Max 6 per team

  // Reset state
  formationState.isActive = true;
  formationState.playersInCastles.clear();
  formationState.selectedCastles.clear();

  // Load formation map
  loadFormationMap();

  // Stop current game
  room.stopGame();
  room.setTimeLimit(0);
  room.setScoreLimit(0);

  // Position teams on their sides
  redPlayers.forEach(player => {
    room.setPlayerDiscProperties(player.id, { 
      x: -320, 
      y: 0, 
      xspeed: 0, 
      yspeed: 0 
    });
    room.setPlayerAvatar(player.id, "");
  });

  bluePlayers.forEach(player => {
    room.setPlayerDiscProperties(player.id, { 
      x: 320, 
      y: 0, 
      xspeed: 0, 
      yspeed: 0 
    });
    room.setPlayerAvatar(player.id, "");
  });

  // Send formation instructions
  sendFormationInstructions();

  // Start formation timeout
  startFormationTimeout();
};

// Send formation instructions to players
const sendFormationInstructions = (): void => {
  const message = `🏟️ MEVKI SEÇIMİ BAŞLADI!\n` +
    `Her takımdan ${formationState.requiredPlayerCount} oyuncu mevkisini seçmelidir.\n` +
    `Mevkilere girerek pozisyonunuzu seçin!\n` +
    `🥅 Kaleci | 🛡️ Defans | ⚽ Orta Saha | ⚡ Forvet`;

  room.sendAnnouncement(message, undefined, 0xFFFF00, "bold", 2);

  // Send team-specific instructions
  const redPlayers = getTeamPlayers(1);
  const bluePlayers = getTeamPlayers(2);

  redPlayers.forEach(player => {
    sendMessage("🔴 Sol taraftaki mevkilere girerek pozisyonunuzu seçin!", player);
  });

  bluePlayers.forEach(player => {
    sendMessage("🔵 Sağ taraftaki mevkilere girerek pozisyonunuzu seçin!", player);
  });

  // Send info to spectators
  const spectators = getSpectatorPlayers();
  spectators.forEach(player => {
    sendMessage("👀 Takımlar mevki seçimi yapıyor. Lütfen bekleyiniz...", player);
  });
};

// Check castle collisions for all players
export const checkCastleCollisions = (): void => {
  if (!formationState.isActive) return;

  const allPlayers = [...getTeamPlayers(1), ...getTeamPlayers(2)];

  allPlayers.forEach(player => {
    const playerObj = room.getPlayer(player.id);
    if (!playerObj) return;

    const playerPos = room.getPlayerDiscProperties(player.id);
    if (!playerPos) return;

    // Check collision with castles
    for (const castle of CASTLES) {
      // Only check castles for the player's team
      if (castle.team !== player.team) continue;

      if (isPlayerInCastle(playerPos, castle)) {
        handleCastleSelection(player, castle);
        break;
      }
    }
  });
};

// Handle castle selection by player
const handleCastleSelection = (player: PlayerAugmented, castle: Castle): void => {
  // Check if this castle is already occupied
  if (formationState.selectedCastles.has(castle.id)) {
    // Check if it's the same player who already selected this castle
    if (formationState.playersInCastles.get(player.id) === castle.id) {
      return; // Player is already in this castle
    }
    
    // Castle is occupied by someone else
    sendMessage(`❌ Bu mevki zaten dolu! (${castle.mevki})`, player);
    
    // Move player back to their side
    const resetX = castle.team === 1 ? -320 : 320;
    room.setPlayerDiscProperties(player.id, { 
      x: resetX, 
      y: 0, 
      xspeed: 0, 
      yspeed: 0 
    });
    return;
  }

  // Remove player from previous castle if they had one
  const previousCastleId = formationState.playersInCastles.get(player.id);
  if (previousCastleId !== undefined) {
    formationState.selectedCastles.delete(previousCastleId);
    room.setPlayerAvatar(player.id, "");
  }

  // Assign player to new castle
  formationState.playersInCastles.set(player.id, castle.id);
  formationState.selectedCastles.add(castle.id);

  // Position player in castle center
  const castleCenter = getCastleCenter(castle);
  room.setPlayerDiscProperties(player.id, {
    x: castleCenter.x,
    y: castleCenter.y,
    xspeed: 0,
    yspeed: 0
  });

  // Set avatar
  room.setPlayerAvatar(player.id, castle.avatar);

  // Announce selection
  const teamName = castle.team === 1 ? "Kırmızı" : "Mavi";
  sendMessage(`✅ ${player.name} - ${teamName} takım ${castle.mevki} mevkisini seçti! ${castle.avatar}`, null);

  // Check if formation is complete
  checkFormationComplete();
};

// Check if formation selection is complete
const checkFormationComplete = (): void => {
  const redPlayers = getTeamPlayers(1);
  const bluePlayers = getTeamPlayers(2);

  // Count selected castles per team
  let redSelected = 0;
  let blueSelected = 0;

  formationState.playersInCastles.forEach((castleId, playerId) => {
    const castle = CASTLES.find(c => c.id === castleId);
    if (castle) {
      if (castle.team === 1) redSelected++;
      if (castle.team === 2) blueSelected++;
    }
  });

  const redRequired = Math.min(redPlayers.length, formationState.requiredPlayerCount);
  const blueRequired = Math.min(bluePlayers.length, formationState.requiredPlayerCount);

  console.log(`[FORMATION] Selection progress - Red: ${redSelected}/${redRequired}, Blue: ${blueSelected}/${blueRequired}`);

  // Check if both teams have selected enough players
  if (redSelected >= redRequired && blueSelected >= blueRequired) {
    completeFormation();
  }
};

// Complete formation and start game
const completeFormation = (): void => {
  if (!formationState.isActive) return;

  console.log("[FORMATION] Formation complete, starting game");

  // Clear timeout
  if (formationTimeout) {
    clearTimeout(formationTimeout);
    formationTimeout = null;
  }

  // Announce completion
  room.sendAnnouncement("✅ Mevki seçimi tamamlandı! Oyun başlıyor...", undefined, 0x00FF00, "bold", 2);

  // Load game map
  loadGameMap();

  // Reset game settings
  room.setTimeLimit(5);
  room.setScoreLimit(3);

  // Reset formation state
  formationState.isActive = false;

  // Start game after short delay
  setTimeout(() => {
    room.startGame();
  }, 2000);
};

// Start formation timeout
const startFormationTimeout = (): void => {
  if (formationTimeout) {
    clearTimeout(formationTimeout);
  }

  formationTimeout = setTimeout(() => {
    if (formationState.isActive) {
      room.sendAnnouncement("⏰ Mevki seçimi süresi doldu! Otomatik başlatılıyor...", undefined, 0xFF0000, "bold", 2);
      
      // Auto-assign players to remaining positions
      autoAssignRemainingPositions();
      
      // Complete formation
      completeFormation();
    }
  }, FORMATION_TIMEOUT);
};

// Auto-assign players to remaining positions
const autoAssignRemainingPositions = (): void => {
  const redPlayers = getTeamPlayers(1).filter(p => !formationState.playersInCastles.has(p.id));
  const bluePlayers = getTeamPlayers(2).filter(p => !formationState.playersInCastles.has(p.id));

  // Get available castles for each team
  const redCastles = CASTLES.filter(c => c.team === 1 && !formationState.selectedCastles.has(c.id));
  const blueCastles = CASTLES.filter(c => c.team === 2 && !formationState.selectedCastles.has(c.id));

  // Auto-assign red players
  redPlayers.slice(0, Math.min(redPlayers.length, redCastles.length)).forEach((player, index) => {
    if (redCastles[index]) {
      const castle = redCastles[index];
      formationState.playersInCastles.set(player.id, castle.id);
      formationState.selectedCastles.add(castle.id);
      
      const castleCenter = getCastleCenter(castle);
      room.setPlayerDiscProperties(player.id, {
        x: castleCenter.x,
        y: castleCenter.y,
        xspeed: 0,
        yspeed: 0
      });
      
      room.setPlayerAvatar(player.id, castle.avatar);
      sendMessage(`🤖 ${player.name} otomatik olarak ${castle.mevki} mevkisine atandı!`, null);
    }
  });

  // Auto-assign blue players
  bluePlayers.slice(0, Math.min(bluePlayers.length, blueCastles.length)).forEach((player, index) => {
    if (blueCastles[index]) {
      const castle = blueCastles[index];
      formationState.playersInCastles.set(player.id, castle.id);
      formationState.selectedCastles.add(castle.id);
      
      const castleCenter = getCastleCenter(castle);
      room.setPlayerDiscProperties(player.id, {
        x: castleCenter.x,
        y: castleCenter.y,
        xspeed: 0,
        yspeed: 0
      });
      
      room.setPlayerAvatar(player.id, castle.avatar);
      sendMessage(`🤖 ${player.name} otomatik olarak ${castle.mevki} mevkisine atandı!`, null);
    }
  });
};

// Force end formation (for admin commands or emergency)
export const forceEndFormation = (): void => {
  if (!formationState.isActive) return;

  console.log("[FORMATION] Force ending formation");

  // Clear timeout
  if (formationTimeout) {
    clearTimeout(formationTimeout);
    formationTimeout = null;
  }

  // Load game map
  loadGameMap();

  // Reset game settings
  room.setTimeLimit(5);
  room.setScoreLimit(3);

  // Reset formation state
  formationState.isActive = false;

  // Clear avatars
  room.getPlayerList().forEach(p => {
    room.setPlayerAvatar(p.id, "");
  });

  // Start game
  room.startGame();

  sendMessage("⚠️ Mevki seçimi iptal edildi. Normal oyun başlatıldı.", null);
};

// Check if formation should be triggered
export const shouldTriggerFormation = (): boolean => {
  if (formationState.isActive) return false;

  const redPlayers = getTeamPlayers(1);
  const bluePlayers = getTeamPlayers(2);
  const spectators = getSpectatorPlayers();

  // Need at least 2 players per team and some balance
  const hasEnoughPlayers = redPlayers.length >= 1 && bluePlayers.length >= 1;
  const isBalanced = Math.abs(redPlayers.length - bluePlayers.length) <= 1;
  const hasNewPlayers = spectators.length > 0; // There are players waiting

  return hasEnoughPlayers && isBalanced && hasNewPlayers;
};

// Check if formation is currently active
export const isFormationActive = (): boolean => {
  return formationState.isActive;
};

// Handle player leaving during formation
export const handlePlayerLeaveFormation = (player: PlayerAugmented): void => {
  if (!formationState.isActive) return;

  // Remove player from formation state
  const castleId = formationState.playersInCastles.get(player.id);
  if (castleId !== undefined) {
    formationState.playersInCastles.delete(player.id);
    formationState.selectedCastles.delete(castleId);

    const castle = CASTLES.find(c => c.id === castleId);
    if (castle) {
      const teamName = castle.team === 1 ? "Kırmızı" : "Mavi";
      sendMessage(`❌ ${player.name} ayrıldı. ${teamName} takım ${castle.mevki} mevkisi boşaldı.`, null);
    }
  }

  // Check if we still have enough players to continue
  const redPlayers = getTeamPlayers(1);
  const bluePlayers = getTeamPlayers(2);

  if (redPlayers.length === 0 || bluePlayers.length === 0) {
    sendMessage("⚠️ Takımlardan biri boş kaldı. Mevki seçimi iptal ediliyor...", null);
    forceEndFormation();
  }
};

// Get formation status info
export const getFormationStatus = (): string => {
  if (!formationState.isActive) {
    return "Mevki seçimi aktif değil.";
  }

  const redPlayers = getTeamPlayers(1);
  const bluePlayers = getTeamPlayers(2);

  let redSelected = 0;
  let blueSelected = 0;

  formationState.playersInCastles.forEach((castleId, playerId) => {
    const castle = CASTLES.find(c => c.id === castleId);
    if (castle) {
      if (castle.team === 1) redSelected++;
      if (castle.team === 2) blueSelected++;
    }
  });

  const redRequired = Math.min(redPlayers.length, formationState.requiredPlayerCount);
  const blueRequired = Math.min(bluePlayers.length, formationState.requiredPlayerCount);

  return `🏟️ Mevki Seçimi Durumu:\n` +
    `🔴 Kırmızı: ${redSelected}/${redRequired} oyuncu seçti\n` +
    `🔵 Mavi: ${blueSelected}/${blueRequired} oyuncu seçti`;
};