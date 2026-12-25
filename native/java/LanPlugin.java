package com.chessrealms.app;

import android.content.Context;
import android.net.wifi.WifiManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Tiny LAN transport for local multiplayer: one phone hosts a TCP server, the others join by IP.
 * Messages are newline-delimited text (JSON) lines. Also provides UDP broadcast room discovery.
 */
@CapacitorPlugin(name = "Lan")
public class LanPlugin extends Plugin {
    private static final int DISCOVERY_PORT = 47810;
    private final Map<Integer, Peer> peers = new ConcurrentHashMap<Integer, Peer>();
    private final ExecutorService sender = Executors.newSingleThreadExecutor();
    private ServerSocket server;
    private volatile Peer upstream;
    private volatile boolean hosting = false;
    private volatile boolean beaconOn = false;
    private volatile boolean listenOn = false;
    private DatagramSocket beaconSock;
    private DatagramSocket listenSock;
    private WifiManager.MulticastLock multicastLock;
    private int nextId = 1;

    private static class Peer {
        final int id;
        final Socket sock;
        final OutputStream out;

        Peer(int id, Socket sock) throws IOException {
            this.id = id;
            this.sock = sock;
            this.out = sock.getOutputStream();
        }

        synchronized void send(String line) throws IOException {
            out.write((line + "\n").getBytes(StandardCharsets.UTF_8));
            out.flush();
        }

        void close() {
            try {
                sock.close();
            } catch (IOException e) {
                // ignore
            }
        }
    }

    @PluginMethod
    public void getIps(PluginCall call) {
        JSArray arr = new JSArray();
        try {
            Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
            while (ifs != null && ifs.hasMoreElements()) {
                NetworkInterface ni = ifs.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) arr.put(a.getHostAddress());
                }
            }
        } catch (Exception e) {
            // ignore
        }
        JSObject r = new JSObject();
        r.put("ips", arr);
        call.resolve(r);
    }

    @PluginMethod
    public void host(final PluginCall call) {
        final int port = call.getInt("port", 8765);
        closeAll();
        final ServerSocket ss;
        try {
            ss = new ServerSocket();
            ss.setReuseAddress(true);
            ss.bind(new InetSocketAddress(port));
        } catch (IOException e) {
            call.reject("Cannot open port " + port + ": " + e.getMessage());
            return;
        }
        server = ss;
        hosting = true;
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                while (hosting && !ss.isClosed()) {
                    try {
                        Socket s = ss.accept();
                        s.setTcpNoDelay(true);
                        int id = nextId++;
                        Peer p = new Peer(id, s);
                        peers.put(id, p);
                        JSObject o = new JSObject();
                        o.put("id", id);
                        o.put("ip", s.getInetAddress().getHostAddress());
                        notifyListeners("peer", o);
                        startReader(p);
                    } catch (IOException e) {
                        // keep accepting while hosting
                    }
                }
            }
        }, "lan-accept");
        t.setDaemon(true);
        t.start();
        JSObject r = new JSObject();
        r.put("port", port);
        call.resolve(r);
    }

    @PluginMethod
    public void join(final PluginCall call) {
        final String ip = call.getString("ip");
        final int port = call.getInt("port", 8765);
        if (ip == null || ip.isEmpty()) {
            call.reject("ip required");
            return;
        }
        closeAll();
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Socket s = new Socket();
                    s.connect(new InetSocketAddress(ip, port), 6000);
                    s.setTcpNoDelay(true);
                    Peer p = new Peer(0, s);
                    upstream = p;
                    startReader(p);
                    JSObject r = new JSObject();
                    r.put("ok", true);
                    call.resolve(r);
                } catch (Exception e) {
                    call.reject("Cannot connect: " + e.getMessage());
                }
            }
        }, "lan-join");
        t.setDaemon(true);
        t.start();
    }

    private void startReader(final Peer p) {
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    BufferedReader br = new BufferedReader(new InputStreamReader(p.sock.getInputStream(), StandardCharsets.UTF_8));
                    String line;
                    while ((line = br.readLine()) != null) {
                        JSObject o = new JSObject();
                        o.put("id", p.id);
                        o.put("data", line);
                        notifyListeners("msg", o);
                    }
                } catch (IOException e) {
                    // connection ended
                }
                peers.remove(p.id);
                if (upstream == p) upstream = null;
                p.close();
                JSObject o = new JSObject();
                o.put("id", p.id);
                notifyListeners("closed", o);
            }
        }, "lan-read-" + p.id);
        t.setDaemon(true);
        t.start();
    }

    @PluginMethod
    public void send(final PluginCall call) {
        final String data = call.getString("data");
        final Integer id = call.getInt("id");
        if (data == null) {
            call.reject("data required");
            return;
        }
        sender.execute(new Runnable() {
            @Override
            public void run() {
                if (hosting) {
                    if (id != null && id.intValue() > 0) {
                        Peer p = peers.get(id);
                        if (p != null) {
                            try {
                                p.send(data);
                            } catch (IOException e) {
                                p.close();
                            }
                        }
                    } else {
                        for (Peer p : peers.values()) {
                            try {
                                p.send(data);
                            } catch (IOException e) {
                                p.close();
                            }
                        }
                    }
                } else {
                    Peer up = upstream;
                    if (up != null) {
                        try {
                            up.send(data);
                        } catch (IOException e) {
                            up.close();
                        }
                    }
                }
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void close(PluginCall call) {
        closeAll();
        call.resolve();
    }

    private void closeAll() {
        hosting = false;
        try {
            if (server != null) server.close();
        } catch (IOException e) {
            // ignore
        }
        server = null;
        for (Peer p : peers.values()) p.close();
        peers.clear();
        Peer up = upstream;
        if (up != null) up.close();
        upstream = null;
    }

    private List<InetAddress> broadcastAddrs() {
        List<InetAddress> out = new ArrayList<InetAddress>();
        try {
            out.add(InetAddress.getByName("255.255.255.255"));
            Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
            while (ifs != null && ifs.hasMoreElements()) {
                NetworkInterface ni = ifs.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    InetAddress b = ia.getBroadcast();
                    if (b != null) out.add(b);
                }
            }
        } catch (Exception e) {
            // ignore
        }
        return out;
    }

    @PluginMethod
    public void beacon(final PluginCall call) {
        final String info = call.getString("info", "{}");
        stopBeaconInternal();
        beaconOn = true;
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    DatagramSocket ds = new DatagramSocket();
                    ds.setBroadcast(true);
                    beaconSock = ds;
                    byte[] buf = info.getBytes(StandardCharsets.UTF_8);
                    while (beaconOn) {
                        for (InetAddress b : broadcastAddrs()) {
                            try {
                                ds.send(new DatagramPacket(buf, buf.length, b, DISCOVERY_PORT));
                            } catch (IOException e) {
                                // ignore single failures
                            }
                        }
                        try {
                            Thread.sleep(1000);
                        } catch (InterruptedException e) {
                            break;
                        }
                    }
                    ds.close();
                } catch (Exception e) {
                    // ignore
                }
            }
        }, "lan-beacon");
        t.setDaemon(true);
        t.start();
        call.resolve();
    }

    @PluginMethod
    public void stopBeacon(PluginCall call) {
        stopBeaconInternal();
        call.resolve();
    }

    private void stopBeaconInternal() {
        beaconOn = false;
        if (beaconSock != null) {
            beaconSock.close();
            beaconSock = null;
        }
    }

    @PluginMethod
    public void discover(PluginCall call) {
        stopDiscoverInternal();
        try {
            WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                multicastLock = wm.createMulticastLock("chessrealms");
                multicastLock.setReferenceCounted(false);
                multicastLock.acquire();
            }
        } catch (Exception e) {
            // ignore: discovery still works on most devices without the lock
        }
        listenOn = true;
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    DatagramSocket ds = new DatagramSocket(null);
                    ds.setReuseAddress(true);
                    ds.bind(new InetSocketAddress(DISCOVERY_PORT));
                    ds.setSoTimeout(1000);
                    listenSock = ds;
                    byte[] buf = new byte[2048];
                    while (listenOn) {
                        DatagramPacket pk = new DatagramPacket(buf, buf.length);
                        try {
                            ds.receive(pk);
                        } catch (SocketTimeoutException e) {
                            continue;
                        }
                        String s = new String(pk.getData(), 0, pk.getLength(), StandardCharsets.UTF_8);
                        JSObject o = new JSObject();
                        o.put("ip", pk.getAddress().getHostAddress());
                        o.put("info", s);
                        notifyListeners("room", o);
                    }
                    ds.close();
                } catch (Exception e) {
                    // ignore
                }
            }
        }, "lan-discover");
        t.setDaemon(true);
        t.start();
        call.resolve();
    }

    @PluginMethod
    public void stopDiscover(PluginCall call) {
        stopDiscoverInternal();
        call.resolve();
    }

    private void stopDiscoverInternal() {
        listenOn = false;
        if (listenSock != null) {
            listenSock.close();
            listenSock = null;
        }
        try {
            if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
        } catch (Exception e) {
            // ignore
        }
        multicastLock = null;
    }

    @Override
    protected void handleOnDestroy() {
        closeAll();
        stopBeaconInternal();
        stopDiscoverInternal();
    }
}
