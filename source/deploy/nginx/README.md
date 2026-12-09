# Nginx 部署速查

## 1. 构建服务器版本

```bash
npm run build -- --target server
```

产物：

- `dist/`：完整站点（包含受限文章）
- `deploy/nginx/access.conf`：由 `permissions.json` 与文章可见性生成的权限规则
- `deploy/nginx/access-map.json`：本地预览服务器使用的同一份访问映射

## 2. 上传

```bash
rsync -av --delete dist/ user@server:/var/www/blog/
scp deploy/nginx/access.conf user@server:/etc/nginx/snippets/blog-access.conf
```

## 3. 密码文件

在服务器上生成，**不要提交到 Git**：

```bash
sudo htpasswd -B /etc/nginx/blog/members.htpasswd alice
sudo chown root:www-data /etc/nginx/blog/members.htpasswd
sudo chmod 640 /etc/nginx/blog/members.htpasswd
```

`permissions.json` 中的 `htpasswd` 必须与这个路径一致。没有 `htpasswd` 时，可以在项目里运行：

```bash
node scripts/passwd.mjs --file members.htpasswd --user alice
```

它生成 Nginx 能读取的 APR1 条目。生产环境仍建议优先使用 bcrypt 并开启 HTTPS。

## 4. 站点配置

以 `site.conf.example` 为起点，放到 `/etc/nginx/sites-available/blog.conf`，链接到 `sites-enabled`，然后：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 5. 新增受限文章

1. 在文章元数据中写 `"visibility": "members"`（或你在 `permissions.json` 里定义的其他 realm）。
2. 重新构建服务器版本。
3. 重新复制 `access.conf` 并 reload Nginx。

文章页、系列首页和它的 `files/<slug>/` 附件目录会自动获得同一把锁。
