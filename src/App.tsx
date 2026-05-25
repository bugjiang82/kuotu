import React, { useState, useEffect } from "react";
import { 
  Upload, Sparkles, Download, RefreshCw, Image as ImageIcon, 
  HelpCircle, AlertCircle, CheckCircle2, ChevronRight, Eye, Layers, Trash2, ArrowRight
} from "lucide-react";
import { ImageMeta } from "./types";
import OutpaintEditor from "./components/OutpaintEditor";

export default function App() {
  const [image, setImage] = useState<ImageMeta | null>(null);
  const [outpaintedSrc, setOutpaintedSrc] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [apiKeySet, setApiKeySet] = useState<boolean>(true);

  // Check backend configuration on load
  useEffect(() => {
    fetch("/api/config-status")
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data.apiKeySet === "boolean") {
          setApiKeySet(data.apiKeySet);
        }
      })
      .catch((err) => console.error("Error fetching config status:", err));
  }, []);

  // Handle files
  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("请上传有效的图片文件！");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        setImage({
          src,
          width: img.width,
          height: img.height,
          name: file.name,
          size: file.size,
          type: file.type,
        });
        // Clear previous results
        setOutpaintedSrc(null);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  // Download logic
  const handleDownload = () => {
    if (!outpaintedSrc) return;
    const link = document.createElement("a");
    link.href = outpaintedSrc;
    link.download = `outpainted_${image?.name || "image.png"}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Remove current image
  const handleResetAll = () => {
    setImage(null);
    setOutpaintedSrc(null);
    setIsEditorOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 font-sans text-slate-100 selection:bg-indigo-500 selection:text-white pb-16">
      
      {/* Top Header */}
      <header id="app-header" className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-rose-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-slate-100 to-slate-300 bg-clip-text text-transparent">
                Gemini AI Outpainter
              </h1>
              <p className="text-[10px] text-slate-400 font-mono">Powered by Gemini 2.5/3.1 Flash</p>
            </div>
          </div>

          <div className="flex items-center space-x-3 text-xs">
            {apiKeySet ? (
              <span className="flex items-center space-x-1.5 bg-emerald-950/80 text-emerald-400 border border-emerald-900 px-3 py-1.5 rounded-full font-medium">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                <span>Gemini API 已连接</span>
              </span>
            ) : (
              <span className="flex items-center space-x-1.5 bg-amber-950/80 text-amber-300 border border-amber-900 px-3 py-1.5 rounded-full font-medium">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                <span>未检测到 API Key，请配置环境变量</span>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 mt-10">
        
        {/* Banner */}
        <div className="text-center mb-10 space-y-3">
          <span className="text-xs font-bold text-indigo-400 tracking-widest uppercase bg-indigo-950/70 border border-indigo-900 px-3.5 py-1 rounded-full">
            智能无缝边缘扩展
          </span>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-100">
            用 AI 给您的照片「无限扩图」
          </h2>
          <p className="max-w-xl mx-auto text-sm text-slate-400 leading-relaxed">
            上传任意图片，拉动边界并输入脑海中的宏大场景。Gemini 模型将无缝生成融合延伸区域，帮您补全并修复周边细节。
          </p>
        </div>

        {/* API Warning Callout if keys are missing from secrets */}
        {!apiKeySet && (
          <div className="mb-8 p-4 bg-amber-950/40 border border-amber-900/60 rounded-xl flex items-start space-x-3.5 text-sm my-4">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-bold text-amber-200">提示: Gemini API 密钥缺失</h4>
              <p className="text-amber-400/90 text-xs leading-relaxed">
                当前项目未设置 <code className="subpixel-antialiased font-mono bg-slate-900 px-1 py-0.5 rounded text-amber-300">GEMINI_API_KEY</code> 环境变量。请点击左上角的 <strong>Settings &gt; Secrets</strong> 面板，添加您的 Gemini 密钥，以便启动图像变换。
              </p>
            </div>
          </div>
        )}

        {/* STEP 1 & 2 Workspace Container */}
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6 sm:p-8 shadow-xl backdrop-blur relative overflow-hidden">
          
          {!image ? (
            /* Dropzone drag area */
            <div
              id="upload-dropzone"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center text-center cursor-pointer transition duration-300 group ${
                dragOver
                  ? "border-indigo-500 bg-indigo-950/20"
                  : "border-slate-800 bg-slate-950/40 hover:border-slate-700/80 hover:bg-slate-950/60"
              }`}
              onClick={() => document.getElementById("file-input")?.click()}
            >
              <input
                id="file-input"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-4 text-slate-400 group-hover:text-indigo-400 group-hover:scale-110 transition duration-300 shadow-inner">
                <Upload className="w-8 h-8" />
              </div>
              <h3 className="font-bold text-slate-200 text-lg group-hover:text-slate-100 transition">
                拖拽并上传待扩图文件
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm leading-relaxed">
                支持 JPG、PNG、WEBP 等，图片大小建议控制在 10MB 内以获得极速体验。
              </p>
              
              <button 
                type="button"
                className="mt-6 px-5 py-2.5 bg-gradient-to-tr from-slate-800 to-slate-900 border border-slate-700 hover:border-slate-600 rounded-lg text-xs font-semibold text-slate-300 hover:text-slate-100 hover:shadow shadow-md transition"
              >
                浏览本地文件 (Pick)
              </button>
            </div>
          ) : (
            /* Image details & Action controls */
            <div className="space-y-6">
              
              {/* Image Preview & Meta header */}
              <div className="flex flex-col md:flex-row gap-6 items-center">
                <div id="original-image-preview-card" className="w-full md:w-1/3 aspect-square max-w-[200px] border border-slate-800 rounded-xl overflow-hidden bg-slate-950 shadow-inner flex items-center justify-center">
                  <img
                    src={image.src}
                    alt={image.name}
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="flex-1 space-y-4">
                  <div>
                    <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded uppercase font-mono">
                      原图源数据 (Meta)
                    </span>
                    <h3 className="text-lg font-bold text-slate-100 mt-1 truncate max-w-md">{image.name}</h3>
                    <p className="text-xs text-slate-400">
                      尺寸: <strong className="text-slate-300">{image.width} × {image.height} 像素</strong> • 
                      大小: <strong className="text-slate-300">{(image.size / 1024).toFixed(1)} KB</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setIsEditorOpen(true)}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-lg flex items-center space-x-1.5 transition active:scale-95 cursor-pointer hover:shadow-indigo-500/20 hover:shadow"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                      <span>开启 8-点交互式扩图窗口</span>
                    </button>

                    <button
                      onClick={handleResetAll}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center space-x-1.5 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>换一张图片</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* OUTPAINTING RESULTS CARD */}
              {outpaintedSrc ? (
                <div id="outpainting-result-display" className="mt-8 pt-8 border-t border-slate-800/80 space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300">
                  <div className="flex justify-between items-center bg-slate-900/60 p-3 rounded-lg border border-slate-800">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-slate-200">扩图补全成功!</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="text-[10px] text-slate-400 font-mono">已完成无缝对齐及场景恢复</span>
                    </div>
                  </div>

                  {/* Contrast Panel */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="text-[11px] text-slate-400 block font-semibold text-center uppercase tracking-wider">
                        1. 原始剪裁区 (Before)
                      </span>
                      <div className="aspect-square bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex items-center justify-center p-2 relative h-[280px]">
                        <img 
                          src={image.src} 
                          alt="Original crop" 
                          className="max-h-full max-w-full object-contain"
                        />
                        <span className="absolute bottom-2.5 left-2.5 bg-slate-900/80 text-[10px] text-slate-300 px-2 py-0.5 rounded border border-slate-800">
                          原图 {image.width}x{image.height}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] text-indigo-300 block font-bold text-center uppercase tracking-wider flex items-center justify-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        2. 智能扩图结果 (After)
                      </span>
                      <div className="aspect-square bg-slate-950 border border-indigo-950/60 rounded-xl overflow-hidden flex items-center justify-center p-2 relative h-[280px] shadow-indigo-550/10 shadow-lg">
                        <img 
                          src={outpaintedSrc} 
                          alt="Outpainted result" 
                          className="max-h-full max-w-full object-contain"
                        />
                        <span className="absolute bottom-2.5 left-2.5 bg-indigo-950/90 text-[10px] text-indigo-300 px-2 py-0.5 rounded border border-indigo-900 font-bold">
                          无缝扩图结果
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Saving Actions */}
                  <div className="flex flex-col sm:flex-row gap-2.5 items-center justify-between pt-4 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80">
                    <div className="text-xs text-slate-400 text-center sm:text-left">
                      💡 <strong>保存提示：</strong>你可以直接点击右侧下载按钮，或者右键点击结果图片并选择 “图片另存为”。
                    </div>

                    <div className="flex space-x-2">
                      <button
                        onClick={handleDownload}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-5 py-2.5 rounded-lg flex items-center space-x-1.5 transition active:scale-95 cursor-pointer shadow-lg hover:shadow"
                      >
                        <Download className="w-4 h-4" />
                        <span>下载高分辨率图片</span>
                      </button>

                      <button
                        onClick={() => setIsEditorOpen(true)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs px-5 py-2.5 rounded-lg flex items-center space-x-1.5 transition"
                      >
                        <RefreshCw className="w-4 h-4 text-indigo-400" />
                        <span>在此结果上继续扩图</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Prompt setup instruction helper */
                <div className="bg-indigo-950/20 border border-indigo-900/50 p-6 rounded-xl space-y-3">
                  <div className="flex items-center space-x-2 text-indigo-300 font-bold text-sm">
                    <Layers className="w-4 h-4 text-indigo-400 animate-pulse" />
                    <span>第 1 步已就绪</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    图片已经加载成功。请立即点击上面的 <strong className="text-slate-200">“开启 8-点交互式扩图窗口”</strong>。系统会弹出一个专用的工作区，让您随意向外侧拉伸，输入您的脑洞创意（例如将头像扩图成整个海滩婚纱照、把风景照扩展到整个宇宙星空等），最后我们将处理好的成果返回这里供您本地保存。
                  </p>
                  
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={() => setIsEditorOpen(true)}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition inline-flex items-center space-x-1"
                    >
                      <span>现在进入扩图窗口</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Feature info footer highlight cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
          <div className="bg-slate-900/30 border border-slate-800 p-4 rounded-xl space-y-1.5 text-center sm:text-left">
            <span className="text-indigo-400 text-xs font-bold block uppercase tracking-wider">8向端网节点</span>
            <p className="text-slate-400 text-xs leading-normal">
              自由拉伸东、西、南、北、以及角点，完美自定义您想要的扩图比例和边框条带。
            </p>
          </div>
          <div className="bg-slate-900/30 border border-slate-800 p-4 rounded-xl space-y-1.5 text-center sm:text-left">
            <span className="text-indigo-400 text-xs font-bold block uppercase tracking-wider">融合图像理解</span>
            <p className="text-slate-400 text-xs leading-normal">
              我们创新的将原始背景底色和清晰原图双向传输给 Gemini，确保拼接细节无缝而自然。
            </p>
          </div>
          <div className="bg-slate-900/30 border border-slate-800 p-4 rounded-xl space-y-1.5 text-center sm:text-left">
            <span className="text-indigo-400 text-xs font-bold block uppercase tracking-wider">多分辨率画布</span>
            <p className="text-slate-400 text-xs leading-normal">
              支持 1:1、16:9、9:16 及 4:3 比例，随时创造出高清的电影画幅或竖版壁纸。
            </p>
          </div>
        </div>
      </main>

      {/* MODAL EDITOR DIALOG POPUP */}
      {isEditorOpen && image && (
        <OutpaintEditor
          imageMeta={image}
          onClose={() => setIsEditorOpen(false)}
          onSuccess={(newImageUrl) => {
            setOutpaintedSrc(newImageUrl);
            setIsEditorOpen(false);
          }}
        />
      )}
    </div>
  );
}
