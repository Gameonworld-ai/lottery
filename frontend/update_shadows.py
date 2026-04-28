import re

with open('src/styles/global.css', 'r') as f:
    css = f.read()

# Replace purple glow with orange glow
css = re.sub(
    r'rgba\(162,\s*89,\s*255,\s*([0-9.]+)\)',
    r'rgba(255, 94, 0, \1)',
    css
)

# Also check for any other left-over dark theme rgba values
# rgba(55,214,255,...) -> cyan glow -> maybe change to orange/red or keep? 
# In light theme, cyan might be hard to read or not match. Let's make it a warm amber/orange rgba(255, 140, 0, ...)
css = re.sub(
    r'rgba\(55,\s*214,\s*255,\s*([0-9.]+)\)',
    r'rgba(255, 140, 0, \1)',
    css
)

# rgba(199,255,95,...) -> lime/green glow -> maybe keep as green for success/online
# rgba(255,77,109,...) -> rose/red -> keep as red

with open('src/styles/global.css', 'w') as f:
    f.write(css)

print("Shadows updated successfully!")
