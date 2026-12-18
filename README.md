# IT 3D — сайт рейтингов, сравнений и калькулятора ПК

Статический сайт на **Astro** для аудитории канала **IT 3D** (`https://dzen.ru/it3d`).
Работает на единой базе проверенных тестов (`src/data/*.json`) и живых цен DNS (`scripts/update_prices.py`).

## Команды

- `npm run dev` — локальный просмотр на `http://127.0.0.1:4321`
- `npm run build` — сборка статического сайта в папку `dist/` (готово к загрузке на любой хостинг)
- `npm run update-prices` — автоматическое обновление цен DNS через `D:\Gemini - Antigravity\Dzen\assets\fetch_dns_prices.py`
