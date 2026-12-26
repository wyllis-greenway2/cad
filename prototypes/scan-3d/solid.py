"""A rough solid from the object's outline in every placed picture (throwaway, `q_photo_to_cad`).

The object is cut out of each picture by a small trained model (U2-Netp), and of the space over the table only what falls inside the outline
in (nearly) every picture is kept. So hollows that no outline shows stay filled, and a side that was never photographed stays too big.
Writes <scan>/3d/solid.stl: a closed mesh standing on z = 0, its longest side 100 (the app scales it to the length the person types).
"""
import numpy as np
import onnxruntime
import pycolmap
from fast_simplification import simplify
from scipy import ndimage
from skimage import measure, transform

TRIANGLES = 8000


def salient(session, picture):
    """How much each pixel belongs to the thing that stands out, 0 to 1, at the picture's own size."""
    x = transform.resize(picture, (320, 320), anti_aliasing=True)  # (also turns 0..255 into 0..1)
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    y = session.run(None, {session.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0, 0]
    y = (y - y.min()) / (y.max() - y.min() + 1e-6)
    return transform.resize(y, picture.shape[:2])


def outline(session, picture, at):
    """The object's pixels: the piece nearest to where the cameras look, found again in a closer square round it."""
    def nearest(mask):
        labels, n = ndimage.label(mask)
        if not n:
            return mask
        sizes = ndimage.sum(mask, labels, range(1, n + 1))
        centres = np.array(ndimage.center_of_mass(mask, labels, range(1, n + 1)))[:, ::-1]
        far = np.linalg.norm(centres - at, axis=1) - 0.1 * np.sqrt(sizes)  # (a big piece may sit further off)
        return labels == 1 + int(np.argmin(far))

    high, wide = picture.shape[:2]
    first = nearest(salient(session, picture) > 0.5)
    if first.sum() < 1000:
        return first
    rows, cols = np.nonzero(first)
    side = int(max(np.ptp(rows), np.ptp(cols)) * 1.5)
    x0 = max(0, int(cols.min() + cols.max()) // 2 - side // 2)
    y0 = max(0, int(rows.min() + rows.max()) // 2 - side // 2)
    fine = np.zeros((high, wide))
    fine[y0:y0 + side, x0:x0 + side] = salient(session, picture[y0:y0 + side, x0:x0 + side])
    return nearest(fine > 0.5)


def closed(faces):
    """Every edge joins exactly two triangles."""
    edges = np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1)
    return bool(np.all(np.unique(edges, axis=0, return_counts=True)[1] == 2))


def write_stl(path, corners):
    """Binary STL; `corners` is (triangles, 3, 3)."""
    normals = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    normals /= np.linalg.norm(normals, axis=1)[:, None] + 1e-12
    record = np.zeros(len(corners), dtype=[("normal", "<f4", 3), ("corners", "<f4", (3, 3)), ("extra", "<u2")])
    record["normal"], record["corners"] = normals, corners
    with open(path, "wb") as f:
        f.write(b"scan".ljust(80) + np.uint32(len(corners)).tobytes() + record.tobytes())


def make_solid(scan, out, model, images, up, floor, focus, weights):
    session = onnxruntime.InferenceSession(str(weights), providers=["CPUExecutionProvider"])
    seen = []
    for image in images:
        picture = pycolmap.Bitmap.read(scan / image.name, as_rgb=True).to_array()
        camera = model.cameras[image.camera_id]
        turn = np.asarray(image.cam_from_world().rotation.matrix())
        shift = np.asarray(image.cam_from_world().translation)
        ahead = turn @ focus + shift
        mask = outline(session, picture, np.asarray(camera.img_from_cam(ahead[None]))[0])
        if mask.sum() > 1000:
            seen.append((camera, turn, shift, mask))
    if len(seen) < 6:
        raise RuntimeError("the object could not be told from its surroundings")
    print(f"The object was cut out of {len(seen)} pictures", flush=True)

    centres = np.array([image.projection_center() for image in images])
    reach = float(np.median(np.linalg.norm(centres - focus, axis=1)))
    x = np.linalg.svd(centres - centres.mean(axis=0))[2][0]
    x -= np.dot(x, up) * up
    x /= np.linalg.norm(x)
    frame = np.array([x, np.cross(up, x), up])  # rows: the grid's axes; z up from the table
    base = focus - np.dot(focus - floor, up) * up
    allow = max(1, round(0.08 * len(seen)))  # (a few outlines may be wrong)

    def carve(low, high, cells):
        step = (high - low).max() / cells
        axes = [np.arange(low[i], high[i], step) for i in range(3)]
        points = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
        missed = np.zeros(len(points), np.uint8)
        left = np.arange(len(points))
        for camera, turn, shift, mask in seen:
            there = (base + points[left] * reach @ frame) @ turn.T + shift
            front = there[:, 2] > 1e-6
            at = np.full((len(left), 2), -1.0)
            at[front] = np.asarray(camera.img_from_cam(there[front]))
            high_, wide = mask.shape
            inside = (at[:, 0] >= 0) & (at[:, 1] >= 0) & (at[:, 0] < wide) & (at[:, 1] < high_)
            # what a picture does not show counts against it, except past an edge that cuts the object off
            outside = ~front
            for cut, past in ((mask[:, 0].any(), at[:, 0] < 0), (mask[:, -1].any(), at[:, 0] >= wide),
                              (mask[0].any(), at[:, 1] < 0), (mask[-1].any(), at[:, 1] >= high_)):
                if not cut:
                    outside |= front & past
            outside[inside] = ~mask[at[inside, 1].astype(int), at[inside, 0].astype(int)]
            missed[left[outside]] += 1
            left = left[missed[left] <= allow]
        full = np.zeros(len(points), bool)
        full[left] = True
        return full.reshape([len(a) for a in axes]), step

    low, high = np.array([-0.7, -0.7, 0.0]), np.array([0.7, 0.7, 1.0])
    full, step = carve(low, high, 90)
    if not full.any():
        raise RuntimeError("the outlines do not agree on any solid")
    cells = np.argwhere(full)
    low, high = low + (cells.min(0) - 3) * step, low + (cells.max(0) + 4) * step
    low[2] = max(0.0, low[2])
    full, step = carve(low, high, 200)
    labels = measure.label(full)
    full = labels == np.argmax(np.bincount(labels.ravel())[1:]) + 1
    smooth = ndimage.gaussian_filter(np.pad(full.astype(np.float32), 3), 1.0)
    verts, faces = measure.marching_cubes(smooth, 0.5, step_size=2, allow_degenerate=False)[:2]
    faces = np.asarray(faces, np.int64)
    if len(faces) > TRIANGLES:
        fewer, less = simplify(verts.astype(np.float32), faces.astype(np.int32), 1 - TRIANGLES / len(faces))
        if closed(less):
            verts, faces = fewer, less
        else:  # (thinning tore it: take it coarser from the start instead)
            verts, faces = measure.marching_cubes(smooth, 0.5, step_size=4, allow_degenerate=False)[:2]
            faces = np.asarray(faces, np.int64)
    verts = np.asarray(verts, float)
    verts *= 100 / np.ptp(verts, axis=0).max()
    verts -= [*(verts[:, :2].min(0) + verts[:, :2].max(0)) / 2, verts[:, 2].min()]
    corners = verts[faces]
    if np.einsum("ij,ij->i", corners[:, 0], np.cross(corners[:, 1], corners[:, 2])).sum() < 0:
        corners = corners[:, ::-1]  # (the triangles face outwards)
    write_stl(out / "solid.stl", corners)
    print(f"Solid: {len(corners)} triangles, closed: {closed(faces)}", flush=True)
