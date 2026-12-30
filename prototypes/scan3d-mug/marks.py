# Read off the seven photos (at 924 x 2000): a box round the mug, the rim's ellipse (left, right, far edge, near edge), the mug's lowest point.
# The handle's side and about how far round it is from facing the camera (degrees, + to the right; measured where it joins the body), None where hidden.
VIEWS = {
    1: dict(box=(95, 595, 890, 1420), rim=(106, 840, 606, 721), low=1411, handle=135),
    2: dict(box=(120, 612, 915, 1292), rim=(130, 721, 623, 697), low=1283, handle=96),
    3: dict(box=(20, 595, 900, 1378), rim=(201, 890, 606, 719), low=1369, handle=-84),
    4: dict(box=(22, 555, 865, 1328), rim=(167, 855, 566, 668), low=1319, handle=-40),
    5: dict(box=(138, 522, 800, 1257), rim=(148, 793, 533, 615), low=1248, handle=21),
    6: dict(box=(172, 568, 905, 1375), rim=(184, 897, 578, 698), low=1366, handle=None),
    7: dict(box=(110, 585, 850, 1396), rim=(122, 841, 596, 713), low=1387, handle=None),
}
# The handle's middle line as seen in photo 2 (the side view), from the upper join round to the lower, and its thickness there in pixels.
HANDLE = (2, 96, [(708, 755), (750, 757), (800, 762), (840, 772), (868, 790), (882, 815), (888, 850), (887, 920), (878, 990), (866, 1030), (845, 1060), (815, 1076), (780, 1083), (740, 1084), (690, 1078)], 45)
