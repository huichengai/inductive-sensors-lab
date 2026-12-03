# INDUCTA LAB — 静态站点部署包

纯前端静态页面：不需要 Node 后端、不需要构建、没有环境变量。

根目录应保持：

```text
index.html
styles.css
app.js
vendor/
  three.module.js
  addons/controls/OrbitControls.js
.nojekyll
```

## Netlify

1. 打开 <https://app.netlify.com/drop>
2. 把整个 `induction-cooker-site` 文件夹（或本目录压缩包）拖入
3. 等待生成 `https://xxxx.netlify.app`

## GitHub Pages

1. 新建 Public 仓库
2. 把本目录内所有文件上传到仓库根目录（不是上传外层文件夹）
3. 确认仓库中有 `vendor/three.module.js` 和 `vendor/addons/controls/OrbitControls.js`
4. 仓库 `Settings → Pages`
5. Source 选 `Deploy from a branch`，分支 `main`，目录 `/ (root)`
6. 访问 `https://<用户名>.github.io/<仓库名>/`

`.nojekyll` 已包含；如果通过网页上传时隐藏文件被跳过，请用 GitHub 的 `Add file → Create new file` 手动创建空的 `.nojekyll`。

## Vercel

在本目录执行：

```bash
npm i -g vercel
vercel
```

Framework 选 `Other`，Build Command 留空，Output Directory 保持 `.`。

> 页面使用 WebGL，浏览器需要较新的 Chrome / Edge / Firefox / Safari。不要直接双击 `index.html` 用 `file://` 打开。
