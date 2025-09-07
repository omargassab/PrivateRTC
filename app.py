import os
from flask import Flask, render_template, request
from flask_babel import Babel, _

# --- App Configuration ---
app = Flask(__name__)
babel = Babel() # <-- CHANGED: Initialize Babel without the app instance first.
basedir = os.path.abspath(os.path.dirname(__file__))

# Configure available languages
LANGUAGES = {'en': 'English', 'es': 'Español'}

class Config:
    LANGUAGES = ['en', 'es']
    BABEL_DEFAULT_LOCALE = 'en'
    BABEL_TRANSLATION_DIRECTORIES = os.path.join(basedir, 'translations')

app.config.from_object(Config)


# --- Language Selection ---

# REMOVED DECORATOR from here. This is now just a regular function.
def get_locale():
    """Get the best matching language for the user."""
    lang = request.args.get('lang')
    if lang and lang in app.config['LANGUAGES']:
        return lang
    return request.accept_languages.best_match(app.config['LANGUAGES'])

# ADDED: Initialize the app with the locale_selector function specified.
# This is the correct way to connect Babel to your app and your selector function.
babel.init_app(app, locale_selector=get_locale)


@app.context_processor
def inject_conf_var():
    """Inject current language into all templates."""
    return dict(CURRENT_LANG=get_locale(), AVAILABLE_LANGS=LANGUAGES)


# --- Route ---
@app.route('/')
def index():
    """Render the main chat interface."""
    return render_template('index.html', title=_('Secure P2P Chat'))


if __name__ == '__main__':
    app.run(debug=True)