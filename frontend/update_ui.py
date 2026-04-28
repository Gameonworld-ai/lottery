import os
import re

def update_file(path, old, new):
    with open(path, 'r') as f:
        content = f.read()
    if old in content:
        content = content.replace(old, new)
        with open(path, 'w') as f:
            f.write(content)

# Update Hero.jsx to make the first stat card large and orange like the reference image
hero_path = 'src/components/Hero.jsx'
with open(hero_path, 'r') as f:
    hero_content = f.read()

hero_content = hero_content.replace(
    'className="stat-card"',
    'className="stat-card hero-main-card"', 1 # Only first one
)
hero_content = hero_content.replace('Prize Pool', 'Prize Pool 💰')
hero_content = hero_content.replace('Time Left', 'Time Left ⏱️')
hero_content = hero_content.replace('Tickets Sold', 'Tickets Sold 🎫')

with open(hero_path, 'w') as f:
    f.write(hero_content)

# Update TopBar.jsx
topbar_path = 'src/components/TopBar.jsx'
update_file(topbar_path, 'className="brand-logo">7</div>', 'className="brand-logo">💎</div>')

# Update global.css to add 3D button effects and the main orange hero card
css_path = 'src/styles/global.css'
with open(css_path, 'r') as f:
    css = f.read()

# Make Hero grid layout better: the main card spans full width or 2 columns if space
css += """

/* STYLISH ADDITIONS */
.hero-main-card {
  grid-column: 1 / -1;
  background: var(--grad-primary);
  color: white;
  padding: 32px 24px;
  border-radius: 28px;
  box-shadow: 0 20px 40px rgba(255, 94, 0, 0.3);
  text-align: center;
  border: none;
}

.hero-main-card .stat-label {
  color: rgba(255, 255, 255, 0.8);
  font-size: 14px;
  letter-spacing: 1.5px;
}

.hero-main-card .stat-value {
  font-size: clamp(40px, 6vw, 64px);
  color: white;
  text-shadow: 0 4px 12px rgba(0,0,0,0.15);
}

.hero-main-card .stat-value.gold {
  background: none;
  -webkit-background-clip: unset;
  background-clip: unset;
  color: white;
}

.hero-main-card .stat-sub {
  color: rgba(255, 255, 255, 0.9);
  font-size: 14px;
}

/* 3D Number Tiles */
.number-tile {
  border-radius: 16px;
  border: 2px solid #fff;
  box-shadow: 0 6px 0 rgba(255, 140, 0, 0.1), 0 10px 20px rgba(0,0,0,0.05);
  font-size: clamp(18px, 2.5vw, 26px);
  background: #ffffff;
}

.number-tile:hover:not(.locked):not(.mine):not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 0 rgba(255, 94, 0, 0.3), 0 16px 30px rgba(255, 94, 0, 0.25);
}

.number-tile:active:not(.locked):not(.mine):not(:disabled) {
  transform: translateY(4px);
  box-shadow: 0 2px 0 rgba(255, 94, 0, 0.3), 0 4px 10px rgba(255, 94, 0, 0.2);
}

.number-tile.mine {
  box-shadow: 0 6px 0 #cc4a00, 0 10px 20px rgba(255, 94, 0, 0.3);
  border: 2px solid #ff7a00;
}

.number-tile.locked {
  box-shadow: 0 6px 0 #c0c0c0, 0 10px 20px rgba(0,0,0,0.05);
  border: 2px solid #e0e0e0;
}

/* Enhance panels */
.panel, .grid-panel {
  border-radius: 32px;
  box-shadow: 0 12px 40px rgba(255, 94, 0, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.8);
}

/* Balance Pill match image */
.balance-pill {
  background: var(--grad-primary);
  border: none;
  box-shadow: 0 12px 24px rgba(255, 94, 0, 0.25);
  color: white;
}
.balance-pill .label { color: rgba(255,255,255,0.8); }
.balance-pill .value { color: white; }

/* General styling */
body {
  font-family: 'Outfit', 'Sora', system-ui, sans-serif;
}
"""

with open(css_path, 'w') as f:
    f.write(css)

# Add Google Font 'Outfit' to index.html if possible to make typography closer to the image
index_path = 'index.html'
if os.path.exists(index_path):
    with open(index_path, 'r') as f:
        index_content = f.read()
    if 'Outfit' not in index_content:
        font_link = '<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;700;800&display=swap" rel="stylesheet">'
        index_content = index_content.replace(
            '<link href="https://fonts.googleapis.com/css2?family=Sora',
            font_link + '\n    <link href="https://fonts.googleapis.com/css2?family=Sora'
        )
        # fallback just in case
        if font_link not in index_content:
             index_content = index_content.replace('</head>', font_link + '\n  </head>')
        
        with open(index_path, 'w') as f:
            f.write(index_content)

print("Stylish UI overhaul applied!")
