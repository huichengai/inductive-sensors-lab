# LVDT LAB — 静态部署包

纯前端 Three.js 页面，无构建步骤、无后端依赖。

保持根目录结构：

```text
index.html
styles.css
app.js
vendor/
.nojekyll
```

## Netlify
将整个目录拖到 https://app.netlify.com/drop

## GitHub Pages
上传本目录所有文件到仓库根目录，Settings → Pages → Deploy from a branch → main / root。
`.nojekyll` 已包含。访问 `https://<用户名>.github.io/<仓库名>/`。

页面必须通过 HTTP 访问，不能直接双击 `index.html`。
