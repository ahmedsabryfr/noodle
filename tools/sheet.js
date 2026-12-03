// gjs -m tools/sheet.js <out.png> : renders every asset with librsvg, the renderer the shell uses
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import cairo from 'gi://cairo';
import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
const dir = Gio.File.new_for_path('core/assets');
const names = [];
const en = dir.enumerate_children('standard::name', 0, null);
let i; while ((i = en.next_file(null))) names.push(i.get_name());
names.sort();
const cell = 190, cols = 7, rows = Math.ceil(names.length / cols);
const surf = new Cairo.ImageSurface(Cairo.Format.ARGB32, cols * cell, rows * cell + 60);
const cr = new Cairo.Context(surf);
cr.setSourceRGB(.14, .075, .125); cr.paint();
names.forEach((n, k) => {
    const x = (k % cols) * cell, y = Math.floor(k / cols) * cell;
    const pb = GdkPixbuf.Pixbuf.new_from_file_at_size(`core/assets/${n}`, cell - 30, cell - 40);
    Gdk.cairo_set_source_pixbuf(cr, pb, x + (cell - pb.get_width()) / 2, y + 8);
    cr.paint();
    cr.setSourceRGB(1, .9, .8); cr.setFontSize(12); cr.moveTo(x + 8, y + cell - 8); cr.showText(n.replace('.svg', ''));
});
// the minis at real bar size on a black bar
cr.setSourceRGB(.05, .035, .047); cr.rectangle(0, rows * cell + 14, cols * cell, 32); cr.fill();
names.filter(n => n.startsWith('mini-')).forEach((n, k) => {
    const pb = GdkPixbuf.Pixbuf.new_from_file_at_size(`core/assets/${n}`, 26, 26);
    Gdk.cairo_set_source_pixbuf(cr, pb, 20 + k * 60, rows * cell + 17); cr.paint();
});
surf.writeToPNG(ARGV[0]);
