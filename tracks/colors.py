"""Daily accent color assignment."""
PALETTE = [
    "#00ffff",  # cyan
    "#ff00aa",  # magenta
    "#ccff00",  # lime
    "#ffaa00",  # amber
    "#8800ff",  # violet
    "#ff0055",  # hot pink
    "#00ffaa",  # teal
    "#ffaa55",  # orange
    "#55ffaa",  # mint
    "#aa55ff",  # purple
]

def get_color_for_day(day_index: int) -> str:
    return PALETTE[day_index % len(PALETTE)]
