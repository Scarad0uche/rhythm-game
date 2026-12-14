#!/usr/bin/env python3
"""
Production launcher for Rhythm Game
Handles running the Flask app with proper configuration
"""

import os
import sys
import argparse
from pathlib import Path

def run_development(port=5000, debug=True):
    """Run in development mode"""
    print(f"🎮 Starting Rhythm Game in DEVELOPMENT mode")
    print(f"📍 URL: http://localhost:{port}")
    print(f"💡 Debug: {'ON' if debug else 'OFF'}")
    print()
    
    from app import app
    app.run(debug=debug, host='0.0.0.0', port=port)

def run_production(port=5000, workers=4):
    """Run in production mode with Gunicorn"""
    print(f"🎮 Starting Rhythm Game in PRODUCTION mode")
    print(f"📍 Listening on 0.0.0.0:{port}")
    print(f"👷 Workers: {workers}")
    print()
    
    try:
        import gunicorn.app.base
    except ImportError:
        print("❌ Gunicorn not installed. Install with:")
        print("   pip install gunicorn")
        sys.exit(1)
    
    class StandaloneApplication(gunicorn.app.base.BaseApplication):
        def __init__(self, app, options=None):
            self.application = app
            self.options = options or {}
            super().__init__()
        
        def load_config(self):
            for key, value in self.options.items():
                self.cfg.set(key.lower(), value)
        
        def load(self):
            return self.application
    
    from app import app
    
    options = {
        'bind': f'0.0.0.0:{port}',
        'workers': workers,
        'worker_class': 'sync',
        'timeout': 120,
        'access_log': '-',
        'error_log': '-',
        'loglevel': 'info',
    }
    
    StandaloneApplication(app, options).run()

def main():
    parser = argparse.ArgumentParser(
        description='Rhythm Game Web Server Launcher',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python launcher.py                  # Run in development mode
  python launcher.py --prod           # Run in production mode
  python launcher.py --port 8080      # Run on port 8080
  python launcher.py --prod --workers 8  # Production with 8 workers
        """
    )
    
    parser.add_argument(
        '--prod', '--production',
        action='store_true',
        dest='production',
        help='Run in production mode (requires gunicorn)'
    )
    
    parser.add_argument(
        '-p', '--port',
        type=int,
        default=5000,
        help='Port to run on (default: 5000)'
    )
    
    parser.add_argument(
        '-w', '--workers',
        type=int,
        default=4,
        help='Number of workers for production mode (default: 4)'
    )
    
    parser.add_argument(
        '--debug',
        action='store_true',
        help='Enable debug mode in development'
    )
    
    args = parser.parse_args()
    
    try:
        if args.production:
            run_production(port=args.port, workers=args.workers)
        else:
            run_development(port=args.port, debug=args.debug)
    except KeyboardInterrupt:
        print("\n\n👋 Shutting down...")
        sys.exit(0)
    except Exception as e:
        print(f"\n❌ Error: {e}")
        sys.exit(1)

if __name__ == '__main__':
    main()
