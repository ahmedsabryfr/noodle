# Ubuntu 24.04 ships GNOME Shell 46, the oldest version Noodle supports.
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      gnome-shell gnome-shell-extension-prefs gjs nodejs dbus dbus-user-session libglib2.0-bin \
      gir1.2-gdkpixbuf-2.0 gir1.2-adw-1 gir1.2-gtk-4.0 fontconfig libgl1-mesa-dri libegl1 procps ca-certificates python3-dbusmock python3-gi librsvg2-common gnome-settings-daemon-common \
    && rm -rf /var/lib/apt/lists/*
RUN useradd -m tester
USER tester
ENV XDG_RUNTIME_DIR=/tmp/run
WORKDIR /home/tester
