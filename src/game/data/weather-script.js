// src/game/data/weather-script.js — 03-DATA §12.3 剧本天气（覆盖随机结果）
// type: 实际天气；forecast: 预报显示（与实际不同时填）
export const WEATHER_SCRIPT = Object.freeze([
  { d0: 147, d1: 149, type: null, forecast: 'typhoon', note: '杜苏芮预警，触发 E04' },   // 实际 cloudy/overcast
  { d0: 150, d1: 151, type: 'typhoon', note: '杜苏芮登陆' },
  { d0: 152, d1: 154, type: 'heavy_rain', note: '台风残余，福州内涝' },
  { d0: 140, d1: 146, type: 'heat', note: '2023 年盛夏' },
  { d0: 160, d1: 172, type: 'heat' },
  { d0: 187, d1: 188, type: 'overcast', note: '台风海葵外围' },
  { d0: 189, d1: 193, type: 'storm', note: '海葵特大暴雨' },
  { d0: 290, d1: 293, type: 'cold', note: '2023 年寒潮，触发 E24' },
  { d0: 368, d1: 380, type: 'humid', note: '2024 回南天，FA 中触发 E23' },
  { d0: 395, d1: 402, type: 'humid' },
  { d0: 459, d1: 459, type: 'storm', note: '高考前暴雨' },
  { d0: 500, d1: 508, type: 'heat', note: '2024 年盛夏' },
  { d0: 510, d1: 512, type: null, forecast: 'typhoon', note: '格美预警，触发 E17' },
  { d0: 513, d1: 514, type: 'typhoon', note: '格美登陆' },
  { d0: 515, d1: 516, type: 'storm', note: '格美残余' },
  { d0: 650, d1: 653, type: 'cold', note: '2024 年寒潮' },
  { d0: 720, d1: 735, type: 'humid', note: '2025 回南天' },
  { d0: 840, d1: 840, type: 'storm', note: '2025 梅雨暴雨' },
  { d0: 870, d1: 880, type: 'heat', note: '2025 盛夏' },
  { d0: 892, d1: 894, type: 'storm', note: '台风外围强降雨（虚构）' },
  { d0: 914, d1: 916, type: 'sunny', note: '开学日前后晴天' },
]);
