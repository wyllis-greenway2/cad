"""Write marker_mat.pdf: the printed mat that gives camera position and real size."""
from pathlib import Path

import cv2
from PIL import Image, ImageDraw, ImageFont

DPI = 600
COLS, ROWS = 7, 9
SQUARE_MM, MARKER_MM = 26.0, 19.0
# Narrow enough for A4, short enough for US Letter.
PAGE_W_MM, PAGE_H_MM = 210.0, 279.4


def px(mm):
    return round(mm / 25.4 * DPI)


def board():
    dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    return cv2.aruco.CharucoBoard((COLS, ROWS), SQUARE_MM / 1000, MARKER_MM / 1000, dictionary)


def main():
    page = Image.new("L", (px(PAGE_W_MM), px(PAGE_H_MM)), 255)
    w, h = px(COLS * SQUARE_MM), px(ROWS * SQUARE_MM)
    left, top = (page.width - w) // 2, px(14)
    page.paste(Image.fromarray(board().generateImage((w, h))), (left, top))

    draw = ImageDraw.Draw(page)
    y = top + h + px(9)
    draw.line([(left, y), (left + px(100), y)], fill=0, width=px(0.4))
    for x in (left, left + px(100)):
        draw.line([(x, y - px(2)), (x, y + px(2))], fill=0, width=px(0.4))
    font = ImageFont.load_default(size=px(3.5))
    draw.text((left, y + px(3)), "This line must measure 100 mm. Print at 100% (not 'fit to page').",
              fill=0, font=font)

    out = Path(__file__).with_name("marker_mat.pdf")
    page.save(out, resolution=DPI)
    page.resize((page.width // 6, page.height // 6)).save(out.with_name("marker_mat_preview.png"))


if __name__ == "__main__":
    main()
