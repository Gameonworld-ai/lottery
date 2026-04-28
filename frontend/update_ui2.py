import re

with open('src/styles/global.css', 'r') as f:
    css = f.read()

css += """
/* BUTTON OVERHAUL */
.btn {
  border-radius: 999px; /* Pill shape like image */
  padding: 16px 24px;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 16px;
  font-weight: 700;
  border: none;
}

.btn-primary {
  background: #ffffff;
  color: #ff3b00;
  box-shadow: 0 8px 20px rgba(0,0,0,0.1);
  border: 2px solid #ff3b00;
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 12px 25px rgba(255, 94, 0, 0.2);
  background: #ff3b00;
  color: white;
}

/* Let's make sure TopBar chip looks like the image's Level chip */
.chip {
  background: var(--grad-primary);
  color: white;
  border: none;
  box-shadow: 0 4px 12px rgba(255, 94, 0, 0.3);
  font-weight: 600;
  padding: 10px 16px;
}
.chip .dot {
  background: #ffffff;
  box-shadow: 0 0 10px #ffffff;
}
.chip.offline .dot {
  background: #ff4d6d;
}

/* User avatar match the image */
.user-avatar {
  border-radius: 20px;
  background: #ffe5d9;
  color: #ff3b00;
  box-shadow: none;
}

/* Stat Sub text */
.stat-sub {
  font-weight: 500;
}

/* Make grid gap bigger */
.number-grid {
  gap: 14px;
}

/* Number tile text color */
.number-tile {
  color: #ff3b00;
}
.number-tile span {
  font-family: 'Outfit', 'Space Grotesk', sans-serif;
  font-weight: 800;
}
"""

with open('src/styles/global.css', 'w') as f:
    f.write(css)

print("More stylish enhancements applied!")
