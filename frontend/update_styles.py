import re

with open('src/styles/global.css', 'r') as f:
    css = f.read()

# 1. Variables
css = re.sub(
    r':root \{.*?(?=\n\})',
    """:root {
  --bg-0: #fff8f2;
  --bg-1: #ffffff;
  --bg-2: #fdf0e6;
  --ink: #1e110a;
  --ink-soft: rgba(30, 17, 10, 0.7);
  --ink-mute: rgba(30, 17, 10, 0.45);

  --accent-pink: #ff5fa2;
  --accent-violet: #ff3b00;
  --accent-cyan: #ff7a00;
  --accent-lime: #00d084;
  --accent-amber: #ffb547;
  --accent-rose: #ff4d6d;

  --grad-primary: linear-gradient(135deg, #ff8c00 0%, #ff3b00 100%);
  --grad-gold: linear-gradient(135deg, #ffdf00 0%, #ff8c00 100%);
  --grad-locked: linear-gradient(135deg, #e0e0e0 0%, #b3b3b3 100%);
  --grad-mine: linear-gradient(135deg, #ff7a00 0%, #ff5f2e 60%, #ff3b00 100%);

  --glass: #ffffff;
  --glass-strong: #fafafa;
  --glass-border: rgba(0, 0, 0, 0.06);
  --shadow-lg: 0 20px 50px rgba(255, 59, 0, 0.12);
  --shadow-glow: 0 0 30px rgba(255, 59, 0, 0.2);""",
    css,
    flags=re.DOTALL
)

# 2. Body background
css = re.sub(
    r'body \{.*?\}',
    """body {
  font-family: 'Sora', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  color: var(--ink);
  background: var(--bg-0);
  background-image:
    radial-gradient(circle at 12% 18%, rgba(255, 140, 0, 0.12) 0%, transparent 40%),
    radial-gradient(circle at 88% 12%, rgba(255, 59, 0, 0.08) 0%, transparent 45%),
    radial-gradient(circle at 70% 92%, rgba(255, 181, 71, 0.12) 0%, transparent 50%);
  background-attachment: fixed;
  min-height: 100vh;
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}""",
    css,
    flags=re.DOTALL
)

# 3. Body before
css = re.sub(
    r'body::before \{.*?\}',
    """body::before {
  content: '';
  position: fixed;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(rgba(0, 0, 0, 0.03) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: radial-gradient(ellipse at center, rgba(0, 0, 0, 1) 0%, transparent 75%);
  z-index: 0;
}""",
    css,
    flags=re.DOTALL
)

# 4. Scrollbar thumb
css = css.replace(
    'background: rgba(255, 255, 255, 0.1);',
    'background: rgba(0, 0, 0, 0.1);'
).replace(
    'background: rgba(255, 255, 255, 0.2);',
    'background: rgba(0, 0, 0, 0.2);'
)

# 5. Topbar
css = css.replace(
    """  background: var(--glass);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);""",
    """  background: #ffffff;
  border: 1px solid var(--glass-border);
  box-shadow: 0 10px 30px rgba(0,0,0,0.03);"""
)

# 6. Hero and other panels
css = css.replace(
    """  background: var(--glass);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);""",
    """  background: #ffffff;
  border: 1px solid var(--glass-border);
  box-shadow: 0 10px 30px rgba(0,0,0,0.03);"""
)

# 7. Stat card background
css = css.replace(
    'background: linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02));',
    'background: #ffffff;'
)

# 8. Number tile hover text
css = css.replace(
    """  transform: translateY(-3px) scale(1.03);
  box-shadow: 0 18px 36px rgba(162, 89, 255, 0.35);""",
    """  color: #ffffff;
  transform: translateY(-3px) scale(1.03);
  box-shadow: 0 18px 36px rgba(255, 94, 0, 0.25);"""
)
css = css.replace(
    """  box-shadow: 0 12px 30px rgba(55, 214, 255, 0.35), inset 0 0 0 2px rgba(255,255,255,0.18);""",
    """  color: #ffffff;
  box-shadow: 0 12px 30px rgba(255, 94, 0, 0.35), inset 0 0 0 2px rgba(255,255,255,0.3);"""
)


# 9. Modal overlay
css = css.replace(
    """  background: rgba(5, 4, 20, 0.7);""",
    """  background: rgba(255, 245, 235, 0.7);"""
)

# 10. Modal body
css = css.replace(
    """  background: linear-gradient(180deg, rgba(40,30,80,0.85), rgba(20,16,50,0.92));""",
    """  background: #ffffff;"""
)

# 11. Modal rows
css = css.replace(
    """  background: rgba(255,255,255,0.04);
  border: 1px solid rgba(255,255,255,0.08);""",
    """  background: rgba(0,0,0,0.02);
  border: 1px solid rgba(0,0,0,0.04);"""
)

# 12. Btn Ghost
css = css.replace(
    """  background: rgba(255,255,255,0.06);
  border: 1px solid var(--glass-border);""",
    """  background: rgba(0,0,0,0.03);
  border: 1px solid rgba(0,0,0,0.08);"""
).replace(
    """  background: rgba(255,255,255,0.12);""",
    """  background: rgba(0,0,0,0.06);"""
)

# 13. Toast
css = css.replace(
    """  background: linear-gradient(180deg, rgba(40,30,80,0.95), rgba(20,16,50,0.98));""",
    """  background: #ffffff;"""
)

# 14. Input row input
css = css.replace(
    """  background: rgba(255,255,255,0.04);
  border: 1px solid var(--glass-border);
  color: var(--ink);""",
    """  background: rgba(0,0,0,0.02);
  border: 1px solid var(--glass-border);
  color: var(--ink);"""
)

# 15. Spinner
css = css.replace(
    """  border: 2px solid rgba(255,255,255,0.2);
  border-top-color: white;""",
    """  border: 2px solid rgba(0,0,0,0.1);
  border-top-color: var(--accent-violet);"""
)

# 16. Replace remaining rgba(255,255,255,...) with dark mode equivalents where they shouldn't be white
css = css.replace(
    """background: rgba(255,255,255,0.03);
  border: 1px solid rgba(255,255,255,0.06);""",
    """background: #ffffff;
  border: 1px solid var(--glass-border);"""
)


with open('src/styles/global.css', 'w') as f:
    f.write(css)

print("Styles updated successfully!")
