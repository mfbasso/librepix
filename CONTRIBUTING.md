# Contributing to Keyword Image Service

Thank you for your interest in contributing! This document provides guidelines for contributing to this project.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/YOUR_USERNAME/keyword-image-service.git`
3. Install dependencies: `npm install`
4. Copy configuration: `cp wrangler.toml.example wrangler.toml`
5. Set up your Cloudflare resources (KV, R2, API keys)

## Development Workflow

1. Create a feature branch: `git checkout -b feature/your-feature-name`
2. Make your changes
3. Run tests: `npm test`
4. Run linter: `npm run lint`
5. Test locally: `npm run dev`
6. Commit your changes with conventional commits
7. Push and create a pull request

## Code Style

- Use TypeScript strict mode
- Follow ESLint configuration
- Write tests for new functionality
- Include JSDoc comments for public APIs
- Use conventional commit messages

## Testing

- Write unit tests for new functions
- Maintain test coverage above 70%
- Test error cases and edge cases
- Mock external dependencies (Flickr API, KV, R2)

## Security

- Never commit API keys or secrets
- Use environment variables for configuration
- Follow security best practices
- Report security issues privately

## Pull Request Process

1. Ensure tests pass and linting is clean
2. Update documentation if needed
3. Add tests for new functionality
4. Describe your changes clearly
5. Link related issues

## Questions?

Feel free to open an issue for questions or discussions!
