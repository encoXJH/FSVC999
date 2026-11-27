import { WEATHER } from '../data/climate.js';
import { VIEWER_TEXT as TEXT } from '../data/text.js';

export function createViewerTools(onWeather) {
  const panel = document.createElement('aside');
  panel.id = 'viewer-tools';
  panel.setAttribute('aria-labelledby', 'viewer-tools-title');
  const title = document.createElement('h2');
  title.id = 'viewer-tools-title';
  title.textContent = TEXT.title;
  const keys = document.createElement('div');
  keys.className = 'viewer-keys';
  for (const [labels, text] of [[['W', 'A', 'S', 'D'], TEXT.move], [['T'], TEXT.top], [['R'], TEXT.reset]]) {
    const row = document.createElement('div');
    const group = document.createElement('span');
    group.className = 'viewer-keycaps';
    for (const label of labels) {
      const key = document.createElement('kbd');
      key.textContent = label;
      group.appendChild(key);
    }
    const hint = document.createElement('span');
    hint.textContent = text;
    row.append(group, hint);
    keys.appendChild(row);
  }

  const weather = document.createElement('label');
  weather.className = 'viewer-weather';
  const caption = document.createElement('span');
  caption.textContent = TEXT.weather;
  const select = document.createElement('select');
  select.id = 'viewer-weather';
  select.setAttribute('aria-describedby', 'viewer-weather-hint');
  for (const { key, name } of Object.values(WEATHER)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = name;
    select.appendChild(option);
  }
  select.value = 'sunny';
  select.addEventListener('change', () => onWeather(select.value));
  weather.append(caption, select);
  const hint = document.createElement('p');
  hint.id = 'viewer-weather-hint';
  hint.textContent = TEXT.weatherHint;
  panel.append(title, keys, weather, hint);
  document.body.appendChild(panel);
  return () => panel.remove();
}
