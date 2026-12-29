# syntax=docker/dockerfile:1
FROM nginx:stable-alpine
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY web/ /srv/shop/
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=6 \
  CMD wget -qO- http://127.0.0.1:8080/ > /dev/null || exit 1
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
