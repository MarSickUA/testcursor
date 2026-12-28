// Погода уличных локаций: ясно, облачно, дождь, туман, гроза. Заготовка: всегда ясно
import { env } from './sky.js';
Object.assign(env, { rain: 0, cloud: 0, fog: 0, wet: 0 }); // 0..1, читают небо, земля, вода и звук
export function initWeather() { }
// Каждый кадр, до updateSky. zone.outdoor === false: под крышей погоды нет
export function updateWeather(dt, time, zone, tod) { }
