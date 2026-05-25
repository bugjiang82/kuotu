import React, { useState, useRef, useEffect } from "react";
import { 
  X, Sparkles, RefreshCw, Layers, Check, AlertCircle, HelpCircle, 
  ChevronRight, ArrowLeftRight, ArrowUpDown, Minimize2, ZoomIn, Info
} from "lucide-react";
import { BoundingBox, ImageMeta, HandleType, AspectRatioType, OutpaintResponse } from "../types";

interface OutpaintEditorProps {
  imageMeta: ImageMeta;
  onClose: () => void;
  onSuccess: (newImageUrl: string) => void;
}

export default function OutpaintEditor({ imageMeta, onClose, onSuccess }: OutpaintEditorProps) {
  const [modelName, setModelName] = useState<string>("gemini-2.5-flash-image");
  const [prompt, setPrompt] = useState<string>("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatioType>("1:1");
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showStatusInUI, setShowStatusInUI] = useState<boolean>(false);

  // Workspace configuration (500x500 coordinate space)
  const workspaceWidth = 500;
  const workspaceHeight = 500;

  // Render scale factor, initialized dynamically
  const [renderDetails, setRenderDetails] = useState<{
    imgX: number;
    imgY: number;
    imgW: number;
    imgH: number;
  }>({ imgX: 100, imgY: 100, imgW: 300, imgH: 300 });

  // Outpaint bounding box state (relative to 500x500 workspace)
  const [box, setBox] = useState<BoundingBox>({ x: 100, y: 100, width: 300, height: 300 });

  // Dragging states
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragType, setDragType] = useState<"box" | HandleType | null>(null);
  const dragStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartBox = useRef<BoundingBox>({ x: 0, y: 0, width: 0, height: 0 });
  const workspaceRef = useRef<HTMLDivElement>(null);

  // Initialize image fitting in 500x500 workspace
  useEffect(() => {
    if (!imageMeta) return;

    // We want the image to fit inside a 300x300 box centered at the workspace
    const maxBound = 300;
    let imgW = imageMeta.width;
    let imgH = imageMeta.height;

    const ratio = imgW / imgH;
    if (ratio > 1) {
      // Wider
      imgW = maxBound;
      imgH = maxBound / ratio;
    } else {
      // Taller
      imgH = maxBound;
      imgW = maxBound * ratio;
    }

    const imgX = (workspaceWidth - imgW) / 2;
    const imgY = (workspaceHeight - imgH) / 2;

    const initialDetails = { imgX, imgY, imgW, imgH };
    setRenderDetails(initialDetails);

    // Bounding box starts exactly enveloping the image
    setBox({
      x: imgX,
      y: imgY,
      width: imgW,
      height: imgH
    });
  }, [imageMeta]);

  // Reset bounding box back to image size
  const handleResetBox = () => {
    setBox({
      x: renderDetails.imgX,
      y: renderDetails.imgY,
      width: renderDetails.imgW,
      height: renderDetails.imgH
    });
    setErrorMsg(null);
  };

  // Drag event handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>, type: "box" | HandleType) => {
    e.preventDefault();
    if (isProcessing) return;

    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    setIsDragging(true);
    setDragType(type);
    dragStartPos.current = { x: clientX, y: clientY };
    dragStartBox.current = { ...box };
  };

  const handleMouseMove = (e: MouseEvent | TouchEvent) => {
    if (!isDragging || !dragType || !workspaceRef.current) return;

    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    // Calculate delta on screen
    const workspaceElement = workspaceRef.current;
    const rect = workspaceElement.getBoundingClientRect();
    const scaleX = workspaceWidth / rect.width;
    const scaleY = workspaceHeight / rect.height;

    const deltaX = (clientX - dragStartPos.current.x) * scaleX;
    const deltaY = (clientY - dragStartPos.current.y) * scaleY;

    const { imgX, imgY, imgW, imgH } = renderDetails;
    const start = dragStartBox.current;

    let newBox = { ...start };

    // Set constraints: box must always contain the original image
    switch (dragType) {
      case "box": {
        // Dragging the whole box is disabled/simplified to avoid slipping out of boundaries
        break;
      }
      case "n": {
        // Drag top edge upwards (reduce Y, increase H)
        const targetY = start.y + deltaY;
        // Constraint: cannot go below 0 (top limits), and cannot shrink past original image top boundary
        newBox.y = Math.min(Math.max(0, targetY), imgY);
        newBox.height = (start.y + start.height) - newBox.y;
        break;
      }
      case "s": {
        // Drag bottom edge downwards (increase H)
        const targetBottom = start.y + start.height + deltaY;
        const maxBottom = Math.max(imgY + imgH, Math.min(workspaceHeight, targetBottom));
        newBox.height = maxBottom - start.y;
        break;
      }
      case "w": {
        // Drag left edge leftwards (reduce X, increase W)
        const targetX = start.x + deltaX;
        newBox.x = Math.min(Math.max(0, targetX), imgX);
        newBox.width = (start.x + start.width) - newBox.x;
        break;
      }
      case "e": {
        // Drag right edge rightwards (increase W)
        const targetRight = start.x + start.width + deltaX;
        const maxRight = Math.max(imgX + imgW, Math.min(workspaceWidth, targetRight));
        newBox.width = maxRight - start.x;
        break;
      }
      case "nw": {
        // Top edge
        const targetY = start.y + deltaY;
        newBox.y = Math.min(Math.max(0, targetY), imgY);
        newBox.height = (start.y + start.height) - newBox.y;
        // Left edge
        const targetX = start.x + deltaX;
        newBox.x = Math.min(Math.max(0, targetX), imgX);
        newBox.width = (start.x + start.width) - newBox.x;
        break;
      }
      case "ne": {
        // Top edge
        const targetY = start.y + deltaY;
        newBox.y = Math.min(Math.max(0, targetY), imgY);
        newBox.height = (start.y + start.height) - newBox.y;
        // Right edge
        const targetRight = start.x + start.width + deltaX;
        const maxRight = Math.max(imgX + imgW, Math.min(workspaceWidth, targetRight));
        newBox.width = maxRight - start.x;
        break;
      }
      case "sw": {
        // Bottom edge
        const targetBottom = start.y + start.height + deltaY;
        const maxBottom = Math.max(imgY + imgH, Math.min(workspaceHeight, targetBottom));
        newBox.height = maxBottom - start.y;
        // Left edge
        const targetX = start.x + deltaX;
        newBox.x = Math.min(Math.max(0, targetX), imgX);
        newBox.width = (start.x + start.width) - newBox.x;
        break;
      }
      case "se": {
        // Bottom edge
        const targetBottom = start.y + start.height + deltaY;
        const maxBottom = Math.max(imgY + imgH, Math.min(workspaceHeight, targetBottom));
        newBox.height = maxBottom - start.y;
        // Right edge
        const targetRight = start.x + start.width + deltaX;
        const maxRight = Math.max(imgX + imgW, Math.min(workspaceWidth, targetRight));
        newBox.width = maxRight - start.x;
        break;
      }
    }

    setBox(newBox);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setDragType(null);
  };

  // Listen to mouse/touch events globally during drag
  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      window.addEventListener("touchmove", handleMouseMove, { passive: false });
      window.addEventListener("touchend", handleMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("touchmove", handleMouseMove);
      window.removeEventListener("touchend", handleMouseUp);
    };
  }, [isDragging, dragType, box]);

  // Generate the composite padded image (base64) using hidden canvas
  const buildPaddedImageBase64 = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        // Determine aspect ratio scaling to ensure we match output standard (e.g., 512x512 or 1024x1024)
        // Let's create a 1024 width/height high quality base-canvas (e.g., standard square)
        const baseSize = 800; // Output base resolution
        let canvasW = baseSize;
        let canvasH = baseSize;

        // Maintain the aspect ratio requested
        if (aspectRatio === "16:9") {
          canvasH = Math.round(baseSize * (9 / 16));
        } else if (aspectRatio === "9:16") {
          canvasW = Math.round(baseSize * (9 / 16));
        } else if (aspectRatio === "4:3") {
          canvasH = Math.round(baseSize * (3 / 4));
        }

        const canvas = document.createElement("canvas");
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext("2d");

        if (!ctx) {
          reject(new Error("Unable to create canvas 2D context"));
          return;
        }

        // Fill background. White serves as clean solid backfill for LLM outpainting boundaries
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvasW, canvasH);

        // Map box coordinates inside workspace (500x500) into output canvas coordinate system
        // Calculate crop bounds
        // To support user selected Output Aspect Ratios, we might need to pad our box bounding coords
        let boxX = box.x;
        let boxY = box.y;
        let boxW = box.width;
        let boxH = box.height;

        const boxRatio = boxW / boxH;
        const targetRatio = canvasW / canvasH;

        let renderBoxW = boxW;
        let renderBoxH = boxH;
        let renderBoxX = boxX;
        let renderBoxY = boxY;

        // If user selection box differs in aspect ratio from target canvas, we adjust to fit
        if (boxRatio < targetRatio) {
          // Box is taller, pad width
          renderBoxW = boxH * targetRatio;
          renderBoxX = boxX - (renderBoxW - boxW) / 2;
        } else {
          // Box is wider, pad height
          renderBoxH = boxW / targetRatio;
          renderBoxY = boxY - (renderBoxH - boxH) / 2;
        }

        // Now, original image relative mapping onto this padded viewport
        const { imgX, imgY, imgW, imgH } = renderDetails;

        // Left, Top of original image relative to the crop window
        const relX = (imgX - renderBoxX) / renderBoxW;
        const relY = (imgY - renderBoxY) / renderBoxH;
        const relW = imgW / renderBoxW;
        const relH = imgH / renderBoxH;

        const targetImgX = relX * canvasW;
        const targetImgY = relY * canvasH;
        const targetImgW = relW * canvasW;
        const targetImgH = relH * canvasH;

        // Draw original high-res image
        ctx.drawImage(img, targetImgX, targetImgY, targetImgW, targetImgH);

        // Fetch data URL
        resolve(canvas.toDataURL("image/png"));
      };
      img.onerror = (e) => reject(e);
      img.src = imageMeta.src;
    });
  };

  // Submit the outpainting request to the backend service
  const handleStartOutpaint = async () => {
    if (!prompt.trim()) {
      setErrorMsg("请输入扩图提示词，用于指导扩充画布里的风景/实物。");
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);

    // Call paid model flow if model requires it, just in case
    if (["gemini-2.5-flash-image", "gemini-3.1-flash-image-preview"].includes(modelName)) {
      // In web container environment, the user has their key, we call backend directly
    }

    try {
      // Generate padded image
      const paddedImageBase64 = await buildPaddedImageBase64();

      const response = await fetch("/api/outpaint", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          originalImage: imageMeta.src,
          paddedImage: paddedImageBase64,
          prompt: prompt,
          modelName: modelName,
          config: {
            aspectRatio: aspectRatio === "free" ? "1:1" : aspectRatio,
          }
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "发生了未知错误，可能 Gemini 服务配额受限或 API Key 无效。");
      }

      onSuccess(data.imageUrl);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "请求失败，请检查网络或稍后重试。");
    } finally {
      setIsProcessing(false);
    }
  };

  // Calculate direction indicator flags
  const borderLeftNum = Math.max(0, Math.round(renderDetails.imgX - box.x));
  const borderRightNum = Math.max(0, Math.round((box.x + box.width) - (renderDetails.imgX + renderDetails.imgW)));
  const borderTopNum = Math.max(0, Math.round(renderDetails.imgY - box.y));
  const borderBottomNum = Math.max(0, Math.round((box.y + box.height) - (renderDetails.imgY + renderDetails.imgH)));

  const isExpandingLeft = borderLeftNum > 3;
  const isExpandingRight = borderRightNum > 3;
  const isExpandingTop = borderTopNum > 3;
  const isExpandingBottom = borderBottomNum > 3;

  return (
    <div className="fixed inset-0 z-50 flex flex-col md:flex-row bg-slate-950/95 backdrop-blur-md overflow-hidden font-sans text-slate-200 animate-in fade-in duration-300">
      
      {/* LEFT: Main Workspace Area */}
      <div className="flex-1 flex flex-col relative min-h-0">
        {/* Header toolbar */}
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/60 backdrop-blur">
          <div className="flex items-center space-x-3">
            <Minimize2 className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-md font-semibold text-slate-100 flex items-center gap-1.5">
                拖拽节点进行扩图选择
                <span className="text-xs bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">交互模式</span>
              </h2>
              <p className="text-xs text-slate-400">拉动周围小白点，创造周围的延伸空白填充感。</p>
            </div>
          </div>
          
          <button 
            onClick={handleResetBox}
            title="重置扩图边框"
            className="flex items-center space-x-1 text-xs text-slate-300 hover:text-indigo-400 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>重置边框</span>
          </button>
        </div>

        {/* Dynamic Sandbox Workspace */}
        <div className="flex-1 flex items-center justify-center p-6 bg-slate-950/40 relative">
          <div 
            ref={workspaceRef}
            id="outpaint-workspace-stage"
            className="relative w-full max-w-[500px] aspect-square rounded-xl border border-dashed border-slate-800 bg-[size:16px_16px] bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] overflow-hidden shadow-2xl"
            style={{ width: `${workspaceWidth}px`, height: `${workspaceHeight}px` }}
          >
            {/* The actual original image rendered as background helper */}
            <div 
              className="absolute pointer-events-none select-none select-img-container opacity-25"
              style={{
                left: `${renderDetails.imgX}px`,
                top: `${renderDetails.imgY}px`,
                width: `${renderDetails.imgW}px`,
                height: `${renderDetails.imgH}px`
              }}
            >
              <img 
                src={imageMeta.src} 
                alt="Ref image" 
                className="w-full h-full object-cover filter blur-xs"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* PADDED SHADOWS: The expansion areas with diagonal stripes/transparent checkers */}
            <div 
              className="absolute pointer-events-none bg-indigo-500/10 border border-dashed border-indigo-400/40 bg-[radial-gradient(#6366f1_1px,transparent_1px)] [background-size:12px_12px]"
              style={{
                left: `${box.x}px`,
                top: `${box.y}px`,
                width: `${box.width}px`,
                height: `${box.height}px`
              }}
            >
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[10px] text-indigo-400/80 bg-slate-950/80 px-2 py-0.5 rounded-full border border-indigo-500/20">
                  扩展生成画布
                </span>
              </div>
            </div>

            {/* The Real Original Image rendering perfectly inside boundaries */}
            <div 
              className="absolute select-none overflow-hidden border border-slate-700 shadow-lg"
              style={{
                left: `${renderDetails.imgX}px`,
                top: `${renderDetails.imgY}px`,
                width: `${renderDetails.imgW}px`,
                height: `${renderDetails.imgH}px`
              }}
            >
              <img 
                src={imageMeta.src} 
                alt="Source for outpainting" 
                className="w-full h-full object-contain pointer-events-none select-none"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* INTERACTIVE BOUNDING RESIZE FRAME WITH 8 DRAGGABLE GRIP NODES */}
            <div 
              className="absolute border-2 border-indigo-500 shadow-indigo-500/10 shadow-2xl"
              style={{
                left: `${box.x}px`,
                top: `${box.y}px`,
                width: `${box.width}px`,
                height: `${box.height}px`
              }}
            >
              {/* Grips for 8 directions */}
              {/* Corners */}
              <div 
                onMouseDown={(e) => handleMouseDown(e, "nw")}
                onTouchStart={(e) => handleMouseDown(e, "nw")}
                className="absolute w-5 h-5 -top-2.5 -left-2.5 border-2 border-indigo-400 bg-white hover:bg-indigo-300 rounded-full cursor-nwse-resize shadow-lg z-10 hover:scale-125 transition-transform" 
              />
              <div 
                onMouseDown={(e) => handleMouseDown(e, "ne")}
                onTouchStart={(e) => handleMouseDown(e, "ne")}
                className="absolute w-5 h-5 -top-2.5 -right-2.5 border-2 border-indigo-400 bg-white hover:bg-indigo-300 rounded-full cursor-nesw-resize shadow-lg z-10 hover:scale-125 transition-transform" 
              />
              <div 
                onMouseDown={(e) => handleMouseDown(e, "sw")}
                onTouchStart={(e) => handleMouseDown(e, "sw")}
                className="absolute w-5 h-5 -bottom-2.5 -left-2.5 border-2 border-indigo-400 bg-white hover:bg-indigo-300 rounded-full cursor-nesw-resize shadow-lg z-10 hover:scale-125 transition-transform" 
              />
              <div 
                onMouseDown={(e) => handleMouseDown(e, "se")}
                onTouchStart={(e) => handleMouseDown(e, "se")}
                className="absolute w-5 h-5 -bottom-2.5 -right-2.5 border-2 border-indigo-400 bg-white hover:bg-indigo-300 rounded-full cursor-nwse-resize shadow-lg z-10 hover:scale-125 transition-transform" 
              />

              {/* Borders */}
              <div 
                onMouseDown={(e) => handleMouseDown(e, "n")}
                onTouchStart={(e) => handleMouseDown(e, "n")}
                className="absolute h-3 left-3 right-3 -top-1.5 cursor-ns-resize z-10 flex justify-center items-center"
              >
                <div className="w-5 h-2 bg-indigo-500 border border-slate-100 rounded-full shadow hover:bg-indigo-300" />
              </div>
              <div 
                onMouseDown={(e) => handleMouseDown(e, "s")}
                onTouchStart={(e) => handleMouseDown(e, "s")}
                className="absolute h-3 left-3 right-3 -bottom-1.5 cursor-ns-resize z-10 flex justify-center items-center"
              >
                <div className="w-5 h-2 bg-indigo-500 border border-slate-100 rounded-full shadow hover:bg-indigo-300" />
              </div>
              <div 
                onMouseDown={(e) => handleMouseDown(e, "w")}
                onTouchStart={(e) => handleMouseDown(e, "w")}
                className="absolute w-3 top-3 bottom-3 -left-1.5 cursor-ew-resize z-10 flex justify-center items-center"
              >
                <div className="h-5 w-2 bg-indigo-500 border border-slate-100 rounded-full shadow hover:bg-indigo-300" />
              </div>
              <div 
                onMouseDown={(e) => handleMouseDown(e, "e")}
                onTouchStart={(e) => handleMouseDown(e, "e")}
                className="absolute w-3 top-3 bottom-3 -right-1.5 cursor-ew-resize z-10 flex justify-center items-center"
              >
                <div className="h-5 w-2 bg-indigo-500 border border-slate-100 rounded-full shadow hover:bg-indigo-300" />
              </div>
            </div>
          </div>
        </div>

        {/* Live Expansion Data & Stats Overlay */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-wrap justify-between items-center text-xs text-slate-400">
          <div className="flex space-x-6">
            <span className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${isExpandingLeft ? "bg-emerald-500 animate-pulse" : "bg-slate-700"}`} />
              左侧: <strong className="text-slate-200">{borderLeftNum}px</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${isExpandingRight ? "bg-emerald-500 animate-pulse" : "bg-slate-700"}`} />
              右侧: <strong className="text-slate-200">{borderRightNum}px</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${isExpandingTop ? "bg-emerald-500 animate-pulse" : "bg-slate-700"}`} />
              上方: <strong className="text-slate-200">{borderTopNum}px</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${isExpandingBottom ? "bg-emerald-500 animate-pulse" : "bg-slate-700"}`} />
              下方: <strong className="text-slate-200">{borderBottomNum}px</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 mt-2 sm:mt-0">
            <span className="bg-indigo-950/80 text-indigo-300 border border-indigo-900 px-2 py-0.5 rounded text-[10px] sm:text-xs">
              预计输出尺寸: {aspectRatio === "1:1" ? "1024x1024" : aspectRatio === "16:9" ? "1024x576" : aspectRatio === "9:16" ? "576x1024" : "800x600"}
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT: Hub Sidebar (Model Settings & AI Prompt Interface) */}
      <div className="w-full md:w-[380px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 flex flex-col justify-between">
        <div className="p-5 flex-1 overflow-y-auto space-y-6">
          <div className="flex justify-between items-center pb-2 border-b border-slate-800">
            <h3 className="font-bold text-slate-100 flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>扩图大模型配置</span>
            </h3>
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-slate-100 hover:bg-slate-800 p-1 rounded-full transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Prompt description tips */}
          <div className="bg-slate-950 p-4 rounded-xl space-y-2.5 border border-slate-800 text-xs">
            <div className="font-medium text-amber-300 flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              扩图建议:
            </div>
            <p className="text-slate-400 leading-relaxed">
              Gemini 扩图模型会根据您框选的透明条带和下面输入的提示词进行融合，例如
              <strong className="text-slate-300">「延展沙滩，蔚蓝蔚蓝的天空和远处的椰子树」</strong>。由于您拉伸了部分空白，输入生动场景可让边缘补缺十分完美。
            </p>
          </div>

          {/* Model Selection */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-300 block uppercase tracking-wider">
              1. 推荐模型 (General Model)
            </label>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setModelName("gemini-2.5-flash-image")}
                className={`flex flex-col text-left p-3 rounded-lg border text-sm transition ${
                  modelName === "gemini-2.5-flash-image"
                    ? "bg-indigo-950/60 border-indigo-500 text-slate-100 shadow-indigo-505/20 shadow-md"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                }`}
              >
                <div className="flex justify-between w-full font-semibold">
                  <span>Gemini 2.5 Flash Image</span>
                  <span className="text-[10px] bg-indigo-900 text-indigo-200 px-1.5 py-0.25 rounded-full">主流</span>
                </div>
                <span className="text-[11px] text-slate-400 mt-1">快速智能的扩图，擅长根据周围景致扩写森林、背景或材质。</span>
              </button>

              <button
                type="button"
                onClick={() => setModelName("gemini-3.1-flash-image-preview")}
                className={`flex flex-col text-left p-3 rounded-lg border text-sm transition ${
                  modelName === "gemini-3.1-flash-image-preview"
                    ? "bg-indigo-950/60 border-indigo-500 text-slate-100 shadow-indigo-505/20 shadow-md"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                }`}
              >
                <div className="flex justify-between w-full font-semibold">
                  <span>Gemini 3.1 Flash Image</span>
                  <span className="text-[10px] bg-amber-900 text-amber-200 px-1.5 py-0.25 rounded-full">超清</span>
                </div>
                <span className="text-[11px] text-slate-400 mt-1">支持细致分辨，细节渲染更佳，带来极高解析度的端到端扩展。</span>
              </button>
            </div>
          </div>

          {/* Aspect Ratio Selection */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-300 block uppercase tracking-wider">
              2. 目标画面输出比例
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { name: "1:1 正方形", value: "1:1" },
                { name: "16:9 宽屏", value: "16:9" },
                { name: "9:16 竖屏", value: "9:16" },
                { name: "4:3 复古", value: "4:3" },
                { name: "自由画幅", value: "free" },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setAspectRatio(item.value as AspectRatioType)}
                  className={`py-2 px-1 text-center rounded border text-xs transition font-medium ${
                    aspectRatio === item.value
                      ? "bg-indigo-600 border-indigo-500 text-slate-100 shadow"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          {/* Prompt Intent Message Box */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-300 block uppercase tracking-wider flex justify-between">
              <span>3. 扩图提示词 (Prompt)</span>
              <span className="text-rose-400 font-semibold">* 必填</span>
            </label>
            <textarea
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (errorMsg && e.target.value.trim()) setErrorMsg(null);
              }}
              rows={4}
              placeholder="描述要扩出来的景象，例如：继续延伸广袤的原野和蓝白相间的落日晚霞，画出周围的山峦细节，需要自然逼真，光影方向一致。"
              className="w-full bg-slate-950 text-slate-100 rounded-lg p-3 text-sm border border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 min-h-[90px]"
            />
          </div>

          {/* Display general errors with icon */}
          {errorMsg && (
            <div className="bg-rose-950/60 text-rose-200 p-3.5 rounded-lg border border-rose-900 text-xs flex items-start space-x-2 animate-bounce">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Action Button Segment */}
        <div className="p-5 border-t border-slate-800 bg-slate-950/50 space-y-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleStartOutpaint}
            className={`w-full py-4 px-4 rounded-xl flex justify-center items-center font-semibold text-sm transition shadow-lg ${
              isProcessing
                ? "bg-slate-800 text-slate-400 cursor-not-allowed"
                : "bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white cursor-pointer hover:shadow-indigo-500/20 active:scale-98"
            }`}
          >
            {isProcessing ? (
              <div className="flex items-center space-x-2.5">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
                <span>AI 神笔极速扩图中...请稍候</span>
              </div>
            ) : (
              <div className="flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
                <span>立即开始智能扩图 (Perform)</span>
              </div>
            )}
          </button>
          
          <p className="text-[10px] text-center text-slate-500 select-none">
            Gemini 图像转换模型具备超凡融合力，扩图保留原核心主体。
          </p>
        </div>
      </div>
    </div>
  );
}
