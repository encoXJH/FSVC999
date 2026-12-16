// 最后一帧只执行剩余秒数。吸收累计帧时间的浮点误差，避免倒计时多走一帧。
export function advanceWorkClock(session, dt, limit) {
  const remaining = Math.max(0, limit - session.elapsed);
  if (remaining - dt <= 1e-9) {
    session.elapsed = limit;
    return remaining;
  }
  session.elapsed += dt;
  return dt;
}
