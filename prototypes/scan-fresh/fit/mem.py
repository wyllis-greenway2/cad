"""Time and peak memory of one cutout. usage: mem.py MODEL SIZE ARENA(0/1)"""
import resource, sys, time, numpy as np, onnxruntime
opts = onnxruntime.SessionOptions(); opts.log_severity_level = 3
opts.enable_cpu_mem_arena = opts.enable_mem_pattern = bool(int(sys.argv[3]))
net = onnxruntime.InferenceSession(sys.argv[1], opts)
i = net.get_inputs()[0]; size = int(sys.argv[2])
x = np.random.default_rng(0).standard_normal((1, 3, size, size)).astype(np.float32)
times = []
for _ in range(3):
    t = time.time()
    try:
        net.run(None, {i.name: x})
    except Exception as e:
        print("size", size, "not accepted; model expects", i.shape, str(e)[:100]); break
    times.append(time.time() - t)
if times:
    print(f"size {size} arena {sys.argv[3]}: {min(times):.2f} s, peak {resource.getrusage(0).ru_maxrss / 1e6:.1f} GB", flush=True)
