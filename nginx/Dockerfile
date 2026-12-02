FROM nginx:1.27-alpine
RUN rm -f /etc/nginx/conf.d/default.conf
COPY conf.d/ /etc/nginx/conf.d/
COPY snippets/ /etc/nginx/snippets/
COPY sites/ /etc/nginx/masaar-sites/
COPY --chmod=755 40-masaar-select-site.sh /docker-entrypoint.d/40-masaar-select-site.sh
