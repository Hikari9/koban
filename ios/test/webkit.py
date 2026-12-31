"""One WebKit page that behaves like the app's: same start script, same message channel. web.js drives it line by line."""
import os, sys, json, gi
gi.require_version('Gtk', '4.0'); gi.require_version('WebKit', '6.0')
from gi.repository import Gtk, GLib, WebKit
home, script = sys.argv[1:3]
say = lambda **k: print(json.dumps(k), flush=True)
s = WebKit.NetworkSession.new(home + '/data', home + '/cache')
c = WebKit.UserContentManager()
c.add_script(WebKit.UserScript.new(open(script).read(), WebKit.UserContentInjectedFrames.TOP_FRAME, WebKit.UserScriptInjectionTime.START, None, None))
c.connect('script-message-received::koban', lambda m, v: say(msg=v.to_string()))
c.register_script_message_handler('koban', None)
w = WebKit.WebView(network_session=s, user_content_manager=c)
w.get_settings().set_enable_write_console_messages_to_stdout(True)
win = Gtk.Window(); win.set_default_size(390, 844); win.set_decorated(False); win.set_child(w); win.present()
w.connect('load-changed', lambda v, e: say(load=e.value_nick))
w.connect('load-failed', lambda v, e, u, x: say(fail=x.message) or True)
def done(v, r, i):
    try: say(id=i, v=v.call_async_javascript_function_finish(r).to_string())
    except Exception as e: say(id=i, err=str(e))
def shot(v, r, a):
    v.get_snapshot_finish(r).save_to_png(a['shot']); say(id=a['id'], v='ok')
buf = b''
def read(f, _):
    global buf
    b = os.read(0, 65536)
    if not b: loop.quit(); return False
    *lines, buf = (buf + b).split(b'\n')
    for l in lines: line(json.loads(l))
    return True
def line(a):
    if 'go' in a: w.load_uri(a['go'])
    elif 'shot' in a: w.get_snapshot(WebKit.SnapshotRegion.VISIBLE, WebKit.SnapshotOptions.NONE, None, shot, a)
    else: w.call_async_javascript_function(a['js'], -1, None, None, None, None, done, a['id'])
GLib.io_add_watch(sys.stdin, GLib.PRIORITY_DEFAULT, GLib.IOCondition.IN | GLib.IOCondition.HUP, read)
loop = GLib.MainLoop(); loop.run()
