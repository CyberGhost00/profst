// rotateBall.ts - Geliştirilmiş falso sistemi

import { room, Game, toAug } from "..";

export const applyRotation = (game: Game, p: PlayerObject) => {
  const pp = toAug(p);
  
  // GÜÇ 0 İSE DİREKT ÇIK
  if (pp.powerLevel === 0) {
    return;
  }
  
  // Oyuncu ve top pozisyonu al
  const playerDisc = room.getPlayerDiscProperties(p.id);
  const ball = room.getDiscProperties(0);
  
  if (!playerDisc || !ball) return;
  
  // Oyuncunun hızını hesapla
  const playerSpeed = Math.sqrt(playerDisc.xspeed ** 2 + playerDisc.yspeed ** 2);
  
  // Düşük hızda falso yok
  if (playerSpeed < 0.5) {
    return;
  }
  
  // Vuruş vektörü (oyuncudan topa)
  const dx = ball.x - playerDisc.x;
  const dy = ball.y - playerDisc.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  
  if (distance > 15) return; // Çok uzaktaysa falso yok
  
  // Normalize edilmiş vektörler
  const hitX = dx / distance;
  const hitY = dy / distance;
  const moveX = playerDisc.xspeed / playerSpeed;
  const moveY = playerDisc.yspeed / playerSpeed;
  
  // Cross product (yan vuruş tespiti)
  const crossProduct = Math.abs(moveX * hitY - moveY * hitX);
  
  // Falso eşiği - daha hassas
  const falsoThreshold = 0.12; // Daha düşük eşik = daha kolay falso
  
  if (crossProduct > falsoThreshold) {
    // FALSO TESPIT EDİLDİ
    
    // Spin yönünü belirle
    const crossSign = moveX * hitY - moveY * hitX;
    let spinX = 0;
    let spinY = 0;
    
    // Takıma göre akıllı spin yönü
    if (p.team === 1) { // Kırmızı takım
      spinX = crossSign > 0 ? 0.8 : -0.8;
      spinY = ball.y < 0 ? 0.6 : -0.6;
    } else if (p.team === 2) { // Mavi takım
      spinX = crossSign > 0 ? -0.8 : 0.8;
      spinY = ball.y < 0 ? 0.6 : -0.6;
    }
    
    // Güç seviyesine göre spin gücü
    const basePower = 3.0;
    const powerMultiplier = 1.0 + (pp.powerLevel - 1.0) * 0.8; // Her güç seviyesi %80 artış
    const spinPower = basePower * powerMultiplier * crossProduct;
    
    // Maksimum spin sınırı
    const maxSpin = 12.0;
    const finalSpinPower = Math.min(spinPower, maxSpin);
    
    // Falso uygula
    game.ballRotation = {
      x: spinX,
      y: spinY,
      power: finalSpinPower,
      targetPower: 0,
      accelerationRate: 0
    };
    
    // Güçlü falso için görsel efekt
    if (finalSpinPower > 6) {
      room.setPlayerAvatar(p.id, "🌀");
      setTimeout(() => room.setPlayerAvatar(p.id, ""), 1000);
    }
    
    console.log(`FALSO: ${pp.name} - Güç: ${finalSpinPower.toFixed(1)}, Cross: ${crossProduct.toFixed(3)}`);
  }
  
  // rotateNextKick özel durumu
  if (game.rotateNextKick) {
    const spMagnitude = Math.sqrt(playerDisc.xspeed ** 2 + playerDisc.yspeed ** 2);
    if (spMagnitude > 0.1) {
      const vecXsp = playerDisc.xspeed / spMagnitude;
      const vecYsp = playerDisc.yspeed / spMagnitude;
      
      game.ballRotation = {
        x: -vecXsp * 0.7,
        y: -vecYsp * 0.7,
        power: 8 + pp.powerLevel * 0.5, // Güç seviyesi etkisi
        targetPower: 0,
        accelerationRate: 0
      };
    }
    game.rotateNextKick = false;
  }
};

// Geliştirilmiş rotateBall fonksiyonu
export const rotateBall = (game: Game) => {
  // Güç kontrolü
  if (!game.ballRotation || game.ballRotation.power < 0.01) {
    room.setDiscProperties(0, {
      xgravity: 0,
      ygravity: 0,
    });
    game.ballRotation.power = 0;
    return;
  }
  
  const ballProps = room.getDiscProperties(0);
  if (!ballProps) {
    game.ballRotation.power = 0;
    return;
  }
  
  // Top hızı
  const speed = Math.sqrt(ballProps.xspeed ** 2 + ballProps.yspeed ** 2);
  
  // Çok yavaş veya durmuş top
  if (speed < 0.8) {
    game.ballRotation.power *= 0.95; // Yavaş azalma
    if (game.ballRotation.power < 0.1) {
      game.ballRotation.power = 0;
      room.setDiscProperties(0, {
        xgravity: 0,
        ygravity: 0,
      });
    }
    return;
  }
  
  // Magnus etkisi - hıza bağlı
  const magnusBase = 0.003; // Temel magnus kuvveti
  const speedFactor = Math.min(1.2, speed / 8); // Hız faktörü (max 1.2x)
  const magnusForce = magnusBase * game.ballRotation.power * speedFactor;
  
  // Havada daha çok etki, yerde daha az
  const surfaceFriction = 0.85; // Yüzey sürtünmesi
  
  // Gravity uygula
  room.setDiscProperties(0, {
    xgravity: magnusForce * game.ballRotation.x,
    ygravity: magnusForce * game.ballRotation.y,
  });
  
  // Güç azalması - hıza bağlı
  const decayRate = speed > 5 ? 0.82 : 0.88; // Hızlı toplar daha az etkili
  game.ballRotation.power *= decayRate * surfaceFriction;
  
  // Minimum eşik
  if (game.ballRotation.power < 0.05) {
    game.ballRotation.power = 0;
    room.setDiscProperties(0, {
      xgravity: 0,
      ygravity: 0,
    });
  }
};